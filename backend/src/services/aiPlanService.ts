// Pipeline: cosine pre-filter -> (optional) LLM picks from allowed IDs only -> guardrails.
import {
  COMPOUND, FULL, LOWER, UPPER, levelNum, targetVector, topExercises, type Level,
} from "./similarityService.ts";
import { applyGuardrails, checkRecovery, type PlanItem } from "./guardrailService.ts";

export interface Ex { id: string; name: string; primaryMuscle: string; equipment: string; difficultyTier: number; movementPattern: string; contraindications: string[] }
export interface PlanUser { experienceLevel: Level; goal: string; availableEquipment: string[]; injuryContraindications: string[]; daysPerWeek: number }
export interface PlannedSession { title: string; date: Date; items: PlanItem[] }

type Group = "UPPER" | "LOWER" | "FULL";
const TEMPLATES: Record<number, [string, Group, number][]> = {
  2: [["Full Body A", "FULL", 0], ["Full Body B", "FULL", 3]],
  3: [["Full Body A", "FULL", 0], ["Full Body B", "FULL", 2], ["Full Body C", "FULL", 4]],
  4: [["Upper Body A", "UPPER", 0], ["Lower Body A", "LOWER", 1], ["Upper Body B", "UPPER", 3], ["Lower Body B", "LOWER", 4]],
  5: [["Upper Body A", "UPPER", 0], ["Lower Body A", "LOWER", 1], ["Upper Body B", "UPPER", 2], ["Lower Body B", "LOWER", 3], ["Upper Body C", "UPPER", 4]],
  6: [["Upper Body A", "UPPER", 0], ["Lower Body A", "LOWER", 1], ["Upper Body B", "UPPER", 2], ["Lower Body B", "LOWER", 3], ["Upper Body C", "UPPER", 4], ["Lower Body C", "LOWER", 5]],
};
const GOAL: Record<string, [string, number, number]> = {
  STRENGTH: ["4-6", 150, 8.5], HYPERTROPHY: ["8-12", 90, 8], ENDURANCE: ["12-15", 60, 7.5],
  WEIGHT_LOSS: ["10-15", 60, 7.5], GENERAL_FITNESS: ["8-12", 75, 7.5],
};
const WEEKS = 4;

async function llmSelect(sessions: { title: string; cands: Ex[] }[], count: number): Promise<string[][] | null> {
  const key = process.env.OPENAI_API_KEY;
  if (!key || key.startsWith("sk-replace")) return null;
  try {
    const allIds = [...new Set(sessions.flatMap((s) => s.cands.map((c) => c.id)))];
    const schema = {
      type: "object", additionalProperties: false, required: ["sessions"],
      properties: { sessions: { type: "array", items: { type: "object", additionalProperties: false, required: ["exerciseIds"],
        properties: { exerciseIds: { type: "array", items: { type: "string", enum: allIds } } } } } },
    };
    const prompt = `Choose ${count} exercises for each session, only from its candidate list. Prefer variety across muscles, compounds first.\n` +
      sessions.map((s, i) => `Session ${i} (${s.title}): ` + s.cands.map((c) => `${c.id}=${c.name}`).join("; ")).join("\n");
    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST", signal: AbortSignal.timeout(15000),
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
      body: JSON.stringify({ model: process.env.OPENAI_MODEL ?? "gpt-4o-mini", messages: [{ role: "user", content: prompt }],
        response_format: { type: "json_schema", json_schema: { name: "plan", strict: true, schema } } }),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
    const parsed = JSON.parse(data.choices?.[0]?.message?.content ?? "") as { sessions: { exerciseIds: string[] }[] };
    if (parsed.sessions.length !== sessions.length) return null;
    const out: string[][] = [];
    for (let i = 0; i < sessions.length; i++) {
      const allowed = new Set(sessions[i]!.cands.map((c) => c.id));
      const ids = [...new Set(parsed.sessions[i]!.exerciseIds)];
      if (ids.length < 3 || ids.some((id) => !allowed.has(id))) return null; // unverified ID: reject everything
      out.push(ids.slice(0, count));
    }
    return out;
  } catch { return null; }
}

export async function buildPlan(user: PlanUser, all: Ex[]) {
  const level = user.experienceLevel, log: string[] = [];
  const days = Math.min(6, Math.max(2, user.daysPerWeek));
  const tpl = TEMPLATES[days]!;
  const have = new Set(["BODYWEIGHT", ...user.availableEquipment]);
  const pool = all.filter((e) => have.has(e.equipment) && e.difficultyTier <= levelNum[level] &&
    !e.contraindications.some((c) => user.injuryContraindications.includes(c)));
  log.push(`Pre-filter: ${pool.length} of ${all.length} exercises match equipment, level and injuries`);

  const count = level === "BEGINNER" ? 5 : 6;
  const specs = tpl.map(([title, group]) => {
    const muscles = group === "UPPER" ? UPPER : group === "LOWER" ? LOWER : FULL;
    const target = targetVector({ equipment: user.availableEquipment, level, goal: user.goal }, muscles);
    const ranked = topExercises(pool.filter((e) => muscles.includes(e.primaryMuscle)), target, 25);
    return { title, muscles, ranked, cands: ranked.map((r) => r.e), variant: "ABC".indexOf(title.slice(-1)) };
  });

  let picks: Ex[][] = specs.map((s) => {
    const used = new Set<string>(), out: Ex[] = [];
    for (let pass = 0; pass < 2; pass++)
      for (const m of s.muscles) {
        if (out.length >= count) break;
        const list = s.cands.filter((e) => e.primaryMuscle === m);
        const e = list[(s.variant + pass) % Math.max(list.length, 1)];
        if (e && !used.has(e.id)) { used.add(e.id); out.push(e); }
      }
    return out;
  });
  const llm = await llmSelect(specs.map((s) => ({ title: s.title, cands: s.cands })), count);
  if (llm) {
    const byId = new Map(all.map((e) => [e.id, e]));
    picks = llm.map((ids) => ids.map((id) => byId.get(id)!));
    log.push("LLM selection accepted: JSON schema valid and every exercise ID verified against the database");
  } else log.push("Deterministic selection used (no LLM key, or the LLM response failed verification)");

  if (picks.some((p) => p.length < 3)) throw new Error("Not enough exercises match your equipment and injuries.");
  const [reps, rest, rpe] = GOAL[user.goal] ?? GOAL.GENERAL_FITNESS!;
  const templatesItems = picks.map((list, i) => {
    const sorted = [...list].sort((a, b) => Number(COMPOUND.has(b.movementPattern)) - Number(COMPOUND.has(a.movementPattern)));
    const items: PlanItem[] = sorted.map((e, k) => ({
      exerciseId: e.id, primaryMuscle: e.primaryMuscle, reps, rest, rpe,
      sets: (level === "ADVANCED" ? 4 : 3) + (level === "INTERMEDIATE" && k === 0 ? 1 : 0),
    }));
    applyGuardrails(specs[i]!.title, items, level, log);
    return items;
  });

  const cycle = tpl.map(([title, , off], i) => ({ title, day: off, muscles: [...new Set(templatesItems[i]!.map((x) => x.primaryMuscle))] }));
  cycle.push(...cycle.slice(0, 1).map((c) => ({ ...c, title: c.title + " (next week)", day: c.day + 7 })));
  const recoveryOk = checkRecovery(cycle, log);

  const now = new Date();
  const mon = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - ((now.getUTCDay() + 6) % 7), 12);
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const sessions: PlannedSession[] = [];
  for (let w = 0; w < WEEKS; w++)
    tpl.forEach(([title, , off], i) => {
      const date = new Date(mon + (w * 7 + off) * 86400000);
      if (date.getTime() < today) return;
      const deload = w === WEEKS - 1;
      const items = templatesItems[i]!.map((x) => ({ ...x, sets: deload ? Math.max(2, x.sets - 1) : x.sets, rpe: deload ? x.rpe - 1 : x.rpe }));
      sessions.push({ title: deload ? `${title} (deload)` : title, date, items });
    });

  const rationale = `${days}-day ${user.goal.toLowerCase().replace("_", " ")} plan for a ${level.toLowerCase()} lifter. ` +
    `Exercises ranked by cosine similarity, restricted to your equipment, level and injuries. Week ${WEEKS} is a deload. ` +
    `Recovery check: ${recoveryOk ? "passed" : "warnings logged"}.`;
  return { days, sessions, rationale, log, usedLlm: Boolean(llm) };
}
