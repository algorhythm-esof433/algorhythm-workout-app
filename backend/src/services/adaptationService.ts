// FR6 closed loop: turn the feedback engine's findings into proposals, and apply an approved one
// to the FUTURE sessions of the active plan. Works without an OpenAI key: the model is only asked
// to pick among the top plateau-swap candidates when OPENAI_API_KEY is set, and any answer that is
// not one of those candidates is ignored.
import { prisma } from "../lib/prisma.ts";
import { evaluate, type Proposal, type SessionHistory } from "./feedbackEngine.ts";
import { exerciseFields, score } from "./exerciseMatch.ts";

const fail = (message: string, status: number, code?: string) => Object.assign(new Error(message), { status, code });
const startOfTodayUTC = () => { const d = new Date(); d.setUTCHours(0, 0, 0, 0); return d; };
const repsMin = (targetReps: string) => Number.parseInt(targetReps, 10) || 0; // "8-12" -> 8

export const proposalFields = {
  id: true, code: true, action: true, trigger: true, rationale: true, params: true, evidence: true, status: true, createdAt: true,
} as const;

async function activePlan(userId: string) {
  return prisma.workoutPlan.findFirst({ where: { userId, isActive: true }, orderBy: { createdAt: "desc" }, select: { id: true } });
}

/** Asks the model to pick one of the given ids; null when there is no key or the answer is not usable. */
async function llmPick(current: string, options: { id: string; name: string }[]): Promise<string | null> {
  const key = process.env.OPENAI_API_KEY;
  if (!key || key.startsWith("sk-replace")) return null;
  try {
    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST", signal: AbortSignal.timeout(10_000),
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
      body: JSON.stringify({
        model: process.env.OPENAI_MODEL ?? "gpt-4o-mini", temperature: 0.2,
        messages: [
          { role: "system", content: "A lifter has plateaued. Pick the best replacement exercise. Answer only with one of the given ids." },
          { role: "user", content: JSON.stringify({ current, options }) },
        ],
        response_format: { type: "json_schema", json_schema: { name: "swap", strict: true, schema: {
          type: "object", additionalProperties: false, required: ["id"], properties: { id: { type: "string", enum: options.map((o) => o.id) } },
        } } },
      }),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
    const id = (JSON.parse(data.choices?.[0]?.message?.content ?? "{}") as { id?: string }).id;
    return options.some((o) => o.id === id) ? id! : null;
  } catch {
    return null;
  }
}

/** Safe replacements for a plateaued lift: same primary muscle, the user's equipment, none of their injured areas. */
async function plateauSwap(userId: string, exerciseId: string) {
  const [user, all] = await Promise.all([
    prisma.user.findUnique({ where: { id: userId }, select: { availableEquipment: true, injuryContraindications: true } }),
    prisma.exercise.findMany({ select: exerciseFields }),
  ]);
  const current = all.find((e) => e.id === exerciseId);
  if (!current) return null;
  const have = new Set(["BODYWEIGHT", ...(user?.availableEquipment ?? [])]);
  const anyGear = !user?.availableEquipment?.length;
  const avoid = new Set(user?.injuryContraindications ?? []);
  const ranked = all
    .filter((e) => e.id !== current.id && e.primaryMuscle === current.primaryMuscle && (anyGear || have.has(e.equipment)) && !e.contraindications.some((c) => avoid.has(c)))
    .map((e) => ({ e, s: score(current, e) }))
    .sort((a, b) => b.s - a.s)
    .slice(0, 3);
  if (!ranked.length) return null;
  const llm = await llmPick(current.name, ranked.map(({ e }) => ({ id: e.id, name: e.name })));
  const pick = ranked.find(({ e }) => e.id === llm) ?? ranked[0]!;
  return {
    current, pick: pick.e, pickedBy: llm ? "llm" : "rule",
    candidates: ranked.map(({ e, s }) => ({ id: e.id, name: e.name, score: s })),
  };
}

/** GET /api/ai/check: evaluate the active plan, store new findings, return the pending proposals. */
export async function runFeedbackCheck(userId: string) {
  const plan = await activePlan(userId);
  if (!plan) return [];
  const sessions = await prisma.workoutSession.findMany({
    where: { planId: plan.id },
    orderBy: { scheduledDate: "asc" },
    select: {
      id: true, scheduledDate: true, status: true,
      plannedExercises: { select: { exerciseId: true, targetReps: true } },
      exerciseLogs: { select: { exerciseId: true, actualWeight: true, actualReps: true, actualRpe: true } },
    },
  });
  const history: SessionHistory[] = sessions.map((s) => {
    const ids = [...new Set([...s.plannedExercises.map((p) => p.exerciseId), ...s.exerciseLogs.map((l) => l.exerciseId)])];
    return {
      sessionId: s.id, scheduledDate: s.scheduledDate,
      status: s.status === "IN_PROGRESS" ? "SCHEDULED" : s.status,
      exercises: ids.map((exerciseId) => ({
        exerciseId,
        repsMin: repsMin(s.plannedExercises.find((p) => p.exerciseId === exerciseId)?.targetReps ?? "0"),
        logs: s.exerciseLogs.filter((l) => l.exerciseId === exerciseId).map((l) => ({ weightKg: l.actualWeight, reps: l.actualReps, rpe: l.actualRpe })),
      })),
    };
  });

  const found = evaluate(history);
  const known = new Set((await prisma.adaptationProposal.findMany({
    where: { userId, dedupeKey: { in: found.map((p) => p.dedupeKey) } }, select: { dedupeKey: true },
  })).map((k) => k.dedupeKey));

  for (const p of found.filter((x) => !known.has(x.dedupeKey))) { // never propose the same finding twice
    const row: Proposal = { ...p, params: { ...p.params }, evidence: { ...p.evidence } };
    if (p.params.exerciseId) {
      const name = (await prisma.exercise.findUnique({ where: { id: String(p.params.exerciseId) }, select: { name: true } }))?.name;
      if (name) row.params.exerciseName = name;
    }
    if (p.action === "SWAP_EXERCISE") {
      const swap = await plateauSwap(userId, String(p.params.exerciseId));
      if (!swap) continue; // no safe replacement: say nothing rather than suggest an unsafe one
      row.params = { ...row.params, replacementId: swap.pick.id, replacementName: swap.pick.name };
      row.evidence = { ...row.evidence, candidates: swap.candidates, pickedBy: swap.pickedBy };
    }
    await prisma.adaptationProposal.create({
      data: { userId, planId: plan.id, code: row.code, action: row.action, dedupeKey: row.dedupeKey, trigger: row.trigger, rationale: row.rationale, params: row.params, evidence: row.evidence as object },
    }).catch(() => undefined); // a parallel check may have stored it first (unique userId + dedupeKey)
  }

  const order = ["HIGH_FATIGUE", "MISSED_STREAK", "FAILED_REPS", "PLATEAU"];
  const pending = await prisma.adaptationProposal.findMany({ where: { userId, planId: plan.id, status: "PENDING" }, select: proposalFields });
  return pending.sort((a, b) => order.indexOf(a.code) - order.indexOf(b.code) || +b.createdAt - +a.createdAt);
}

/** Take `pct` % of the sets out of a session, from the exercises with the most sets, keeping at least 2 each. */
function trimSets(sets: { id: string; targetSets: number }[], pct: number) {
  const next = sets.map((s) => ({ ...s }));
  const total = next.reduce((a, s) => a + s.targetSets, 0);
  let remove = total - Math.round(total * (1 - pct / 100));
  while (remove > 0) {
    const top = next.filter((s) => s.targetSets > 2).sort((a, b) => b.targetSets - a.targetSets)[0];
    if (!top) break;
    top.targetSets--; remove--;
  }
  return next.filter((s, i) => s.targetSets !== sets[i]!.targetSets);
}

/** POST /api/ai/proposals/:id/approve: changes only scheduled sessions from today on. */
export async function approveProposal(userId: string, proposalId: string) {
  const prop = await prisma.adaptationProposal.findFirst({ where: { id: proposalId, userId } }); // ownership check
  if (!prop) throw fail("Proposal not found", 404);
  if (prop.status !== "PENDING") throw fail("Proposal already resolved", 409, "ALREADY_RESOLVED");

  const today = startOfTodayUTC();
  const future = await prisma.workoutSession.findMany({
    where: { planId: prop.planId, status: "SCHEDULED", scheduledDate: { gte: today } },
    orderBy: { scheduledDate: "asc" },
    select: { id: true, scheduledDate: true, plannedExercises: { select: { id: true, exerciseId: true, targetSets: true, targetWeight: true } } },
  });
  const p = prop.params as Record<string, number | string>;
  const pct = Number(p.pct ?? 0);
  const note = `${prop.action}:${pct || ""}${p.exerciseName ? `:${p.exerciseName}` : ""}${p.replacementName ? `:${p.replacementName}` : ""}`;
  const touched = new Set<string>();

  await prisma.$transaction(async (tx) => {
    const scale = async (list: typeof future) => {
      for (const s of list) {
        for (const c of trimSets(s.plannedExercises, pct)) await tx.plannedExercise.update({ where: { id: c.id }, data: { targetSets: c.targetSets } });
        touched.add(s.id);
      }
    };
    switch (prop.action) {
      case "DELOAD": {
        const end = new Date(+today + Number(p.windowDays ?? 7) * 86_400_000);
        await scale(future.filter((s) => s.scheduledDate < end));
        break;
      }
      case "REDUCE_VOLUME":
        await scale(future.slice(0, Number(p.sessions ?? 3)));
        break;
      case "REDUCE_LOAD":
        for (const s of future) for (const e of s.plannedExercises.filter((x) => x.exerciseId === p.exerciseId)) {
          if (e.targetWeight) await tx.plannedExercise.update({ where: { id: e.id }, data: { targetWeight: Math.round(e.targetWeight * (1 - pct / 100) * 2) / 2 } });
          touched.add(s.id);
        }
        break;
      case "SWAP_EXERCISE":
        for (const s of future) {
          if (s.plannedExercises.some((x) => x.exerciseId === p.replacementId)) continue; // already in that session
          for (const e of s.plannedExercises.filter((x) => x.exerciseId === p.exerciseId)) {
            await tx.plannedExercise.update({ where: { id: e.id }, data: { exerciseId: String(p.replacementId), targetWeight: null } });
            touched.add(s.id);
          }
        }
        break;
    }
    // shown on the workout screen, e.g. "DELOAD:15" (the UI translates it)
    if (touched.size) await tx.workoutSession.updateMany({ where: { id: { in: [...touched] } }, data: { adaptationNotes: note } });
    await tx.adaptationProposal.update({ where: { id: prop.id }, data: { status: "APPROVED", resolvedAt: new Date() } });
  });
  return { applied: prop.action, sessionsUpdated: touched.size };
}

/** POST /api/ai/proposals/:id/dismiss */
export async function dismissProposal(userId: string, proposalId: string) {
  const prop = await prisma.adaptationProposal.findFirst({ where: { id: proposalId, userId } });
  if (!prop) throw fail("Proposal not found", 404);
  if (prop.status !== "PENDING") throw fail("Proposal already resolved", 409, "ALREADY_RESOLVED");
  await prisma.adaptationProposal.update({ where: { id: prop.id }, data: { status: "DISMISSED", resolvedAt: new Date() } });
  return { dismissed: true };
}
