import { prisma } from '../config/db';
import { openai, MODEL } from '../config/openai';
import { ExerciseRow, ScoredExercise, Tier, TIER_LEVEL } from '../types/ai';
import { evaluate, Proposal, SessionHistory } from './feedbackEngine';
import { rankAlternatives } from './pivotService';
import { expandEquipment } from './similarityService';
import { containsMedicalClaim } from './guardrailService';

const err = (message: string, status: number) => Object.assign(new Error(message), { status });

/** Bounded LLM choice: model may ONLY return one of the deterministic top-3 IDs. Falls back to rank #1. */
async function chooseSwap(current: ExerciseRow, alts: ScoredExercise[]) {
  const fallback = { id: alts[0].exercise.id, reason: 'Closest biomechanical match to the original movement.' };
  try {
    const res = await openai.chat.completions.create({
      model: MODEL, temperature: 0.2,
      messages: [
        { role: 'system', content: 'Pick the best replacement exercise for a lifter who has plateaued. Choose only from the given IDs. Give a one-sentence training reason. No medical claims.' },
        { role: 'user', content: JSON.stringify({ current: current.name, options: alts.map((a) => ({ id: a.exercise.id, name: a.exercise.name, pattern: a.exercise.movementPattern, equipment: a.exercise.equipment })) }) },
      ],
      response_format: { type: 'json_schema', json_schema: { name: 'swap_choice', strict: true, schema: {
        type: 'object', additionalProperties: false, required: ['choiceId', 'reason'],
        properties: { choiceId: { type: 'integer', enum: alts.map((a) => a.exercise.id) }, reason: { type: 'string' } },
      } as any } },
    });
    const p = JSON.parse(res.choices[0].message.content ?? '');
    if (alts.some((a) => a.exercise.id === p.choiceId) && !containsMedicalClaim(p.reason)) return { id: p.choiceId as number, reason: p.reason as string };
  } catch { /* network/schema failure → deterministic fallback */ }
  return fallback;
}

/** GET /api/ai/check – run after a session is completed or when the dashboard loads. */
export async function runFeedbackCheck(userId: number) {
  const plan = await prisma.workoutPlan.findFirst({
    where: { userId, status: 'ACTIVE' },
    include: { sessions: { orderBy: { scheduledDate: 'asc' }, include: { exercises: { include: { logs: true } } } } },
  });
  if (!plan) return [];

  const history: SessionHistory[] = plan.sessions.map((s) => ({
    sessionId: s.id, planId: s.planId, scheduledDate: s.scheduledDate, weekNumber: s.weekNumber, focus: s.focus,
    status: s.status as SessionHistory['status'],
    exercises: s.exercises.map((e) => ({
      exerciseId: e.exerciseId, repsMin: e.repsMin, repsMax: e.repsMax, targetSets: e.targetSets,
      logs: e.logs.map((l) => ({ weightKg: l.weightKg, reps: l.reps, rpe: l.rpe })),
    })),
  }));

  let proposals: Proposal[] = evaluate(history);
  if (!proposals.length) return [];

  const known = await prisma.adaptationProposal.findMany({ where: { userId, dedupeKey: { in: proposals.map((p) => p.dedupeKey) } }, select: { dedupeKey: true } });
  const seen = new Set(known.map((k) => k.dedupeKey));
  proposals = proposals.filter((p) => !seen.has(p.dedupeKey));   // never re-propose (pending, approved or dismissed)

  const created = [];
  for (const p of proposals) {
    if (p.action === 'SWAP_EXERCISE') {
      const [all, prof] = await Promise.all([prisma.exercise.findMany(), prisma.userProfile.findUnique({ where: { userId } })]);
      const pool = all as ExerciseRow[];
      const current = pool.find((e) => e.id === Number(p.params.exerciseId))!;
      const alts = rankAlternatives(current, pool, {
        allowedEquipment: expandEquipment(prof?.equipment ?? ['bodyweight']),
        excludeIds: new Set(), maxDifficulty: TIER_LEVEL[(prof?.experience as Tier) ?? 'beginner'], reason: 'PLATEAU',
      });
      if (!alts.length) continue;
      const pick = await chooseSwap(current, alts);
      p.params = { ...p.params, replacementId: pick.id };
      p.rationale += ` Suggested: ${alts.find((a) => a.exercise.id === pick.id)!.exercise.name} – ${pick.reason}`;
      p.evidence = { ...p.evidence, candidates: alts.map((a) => ({ id: a.exercise.id, score: +a.score.toFixed(3) })) };
    }
    const row = await prisma.adaptationProposal.create({
      data: { userId, planId: plan.id, code: p.code, action: p.action, dedupeKey: p.dedupeKey, trigger: p.trigger, rationale: p.rationale, params: p.params, evidence: p.evidence as any },
    });
    await prisma.aiDecisionLog.create({ data: { userId, planId: plan.id, kind: 'ADAPTATION_PROPOSED', payload: { proposalId: row.id, trigger: p.trigger, evidence: p.evidence, thresholds: 'see feedbackEngine.THRESHOLDS' } as any } });
    created.push(row);
  }
  return created;
}

/** POST /api/ai/proposals/:id/approve – applies the change to FUTURE, unlogged sessions only. */
export async function approveProposal(userId: number, proposalId: number) {
  const prop = await prisma.adaptationProposal.findUnique({ where: { id: proposalId } });
  if (!prop || prop.userId !== userId) throw err('Proposal not found', 404);   // ownership guard
  if (prop.status !== 'PENDING') throw err('Proposal already resolved', 409);

  const today = new Date(); today.setUTCHours(0, 0, 0, 0);
  const future = await prisma.workoutSession.findMany({
    where: { planId: prop.planId, status: 'SCHEDULED', scheduledDate: { gte: today } },
    orderBy: { scheduledDate: 'asc' }, include: { exercises: true },
  });
  const params = prop.params as Record<string, number>;
  let touched = 0;

  const scaleSets = async (sessions: typeof future, pct: number) => {
    for (const s of sessions) for (const e of s.exercises) {
      await prisma.sessionExercise.update({ where: { id: e.id }, data: { targetSets: Math.max(2, Math.round(e.targetSets * (1 - pct / 100))), coachNote: `AI adaptation: -${pct}% volume` } });
      touched++;
    }
  };

  switch (prop.action) {
    case 'DELOAD': {
      const end = new Date(today.getTime() + (params.windowDays ?? 7) * 86_400_000);
      await scaleSets(future.filter((s) => s.scheduledDate < end), params.pct); break;
    }
    case 'REDUCE_VOLUME': await scaleSets(future.slice(0, params.sessions ?? 3), params.pct); break;
    case 'REDUCE_LOAD':
      for (const s of future) for (const e of s.exercises.filter((x) => x.exerciseId === params.exerciseId)) {
        await prisma.sessionExercise.update({ where: { id: e.id }, data: { coachNote: `AI adaptation: lower working weight ~${params.pct}%` } }); touched++;
      } break;
    case 'SWAP_EXERCISE':
      for (const s of future) for (const e of s.exercises.filter((x) => x.exerciseId === params.exerciseId)) {
        await prisma.sessionExercise.update({ where: { id: e.id }, data: { exerciseId: params.replacementId, originalExerciseId: e.originalExerciseId ?? e.exerciseId, coachNote: 'AI adaptation: plateau swap' } }); touched++;
      } break;
  }
  // Safety invariant: volume only goes DOWN and swaps keep the same primary muscle,
  // so G4–G6 cannot be violated by an approved adaptation (re-run applyGuardrails if you add upward adjustments).
  await prisma.adaptationProposal.update({ where: { id: prop.id }, data: { status: 'APPROVED', resolvedAt: new Date() } });
  await prisma.aiDecisionLog.create({ data: { userId, planId: prop.planId, kind: 'ADAPTATION_APPLIED', payload: { proposalId: prop.id, action: prop.action, rowsUpdated: touched } } });
  return { applied: prop.action, rowsUpdated: touched };
}

export async function dismissProposal(userId: number, proposalId: number) {
  const prop = await prisma.adaptationProposal.findUnique({ where: { id: proposalId } });
  if (!prop || prop.userId !== userId) throw err('Proposal not found', 404);
  if (prop.status !== 'PENDING') throw err('Proposal already resolved', 409);
  await prisma.adaptationProposal.update({ where: { id: prop.id }, data: { status: 'DISMISSED', resolvedAt: new Date() } });
  return { dismissed: true };
}
