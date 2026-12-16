import { prisma } from '../config/db';
import { ExerciseRow, PivotReason, ScoredExercise, Tier, TIER_LEVEL } from '../types/ai';
import { expandEquipment } from './similarityService';
import { BOUNDS } from './guardrailService';

const jaccard = (a: string[], b: string[]) => {
  const A = new Set(a), B = new Set(b);
  const inter = [...A].filter((x) => B.has(x)).length;
  const uni = new Set([...A, ...B]).size;
  return uni === 0 ? 1 : inter / uni;
};

/** Deterministic "biomechanical equivalence" ranking – no LLM needed, so it is instant (NFR4). */
export function rankAlternatives(
  current: ExerciseRow, pool: ExerciseRow[],
  o: { allowedEquipment: Set<string>; excludeIds: Set<number>; maxDifficulty: number; reason: PivotReason | 'PLATEAU'; limit?: number },
): ScoredExercise[] {
  return pool
    .filter((e) => e.id !== current.id && !o.excludeIds.has(e.id)
      && e.primaryMuscle === current.primaryMuscle
      && o.allowedEquipment.has(e.equipment) && e.difficulty <= o.maxDifficulty)
    .filter((e) => o.reason !== 'EQUIPMENT_TAKEN' || e.equipment !== current.equipment)
    .filter((e) => o.reason !== 'JOINT_DISCOMFORT' || !e.stressedJoints.some((j) => current.stressedJoints.includes(j)))
    .map((exercise) => ({
      exercise,
      score:
        0.45 * (exercise.movementPattern === current.movementPattern ? 1 : 0) +
        0.30 * jaccard(exercise.secondaryMuscles, current.secondaryMuscles) +
        0.25 * (1 - Math.abs(exercise.difficulty - current.difficulty) / 2) -
        (o.reason === 'JOINT_DISCOMFORT' ? 0.05 * exercise.stressedJoints.length : 0),
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, o.limit ?? 3);
}

/** POST /api/sessions/:id/pivot  – "One-Click Gym Emergency Swap" */
export async function pivotExercise(userId: number, sessionId: number, sessionExerciseId: number, reason: PivotReason) {
  const session = await prisma.workoutSession.findUnique({
    where: { id: sessionId }, include: { plan: true, exercises: { include: { logs: true } } },
  });
  if (!session || session.plan.userId !== userId) throw Object.assign(new Error('Session not found'), { status: 404 }); // ownership guard
  if (session.status === 'COMPLETED') throw Object.assign(new Error('Session already completed'), { status: 409 });

  const target = session.exercises.find((e) => e.id === sessionExerciseId);
  if (!target) throw Object.assign(new Error('Exercise not in this session'), { status: 404 });

  // SHORT_ON_TIME → trim the REMAINING (un-logged) work instead of swapping
  if (reason === 'SHORT_ON_TIME') {
    const remaining = session.exercises.filter((e) => e.logs.length === 0);
    for (const e of remaining) {
      await prisma.sessionExercise.update({
        where: { id: e.id },
        data: { targetSets: Math.max(2, e.targetSets - 1), restSeconds: Math.max(BOUNDS.minRest, Math.min(e.restSeconds, 60)), coachNote: 'Trimmed: short on time' },
      });
    }
    await prisma.aiDecisionLog.create({ data: { userId, planId: session.planId, kind: 'PIVOT', payload: { reason, action: 'TRIM', exercisesTrimmed: remaining.map((e) => e.id) } } });
    return { action: 'TRIM' as const, trimmed: remaining.length };
  }

  const [pool, prof] = await Promise.all([prisma.exercise.findMany(), prisma.userProfile.findUnique({ where: { userId } })]);
  const all = pool as ExerciseRow[];
  const current = all.find((e) => e.id === target.exerciseId)!;
  const ranked = rankAlternatives(current, all, {
    allowedEquipment: expandEquipment(prof?.equipment ?? ['bodyweight']),
    excludeIds: new Set(session.exercises.map((e) => e.exerciseId)),
    maxDifficulty: TIER_LEVEL[(prof?.experience as Tier) ?? 'beginner'],
    reason,
  });
  if (!ranked.length) throw Object.assign(new Error('No suitable alternative found'), { status: 422 });

  const best = ranked[0];
  await prisma.sessionExercise.update({
    where: { id: target.id },
    data: { exerciseId: best.exercise.id, originalExerciseId: target.originalExerciseId ?? target.exerciseId, coachNote: `Swapped (${reason})` },
  });
  await prisma.aiDecisionLog.create({
    data: { userId, planId: session.planId, kind: 'PIVOT', payload: {
      reason, from: { id: current.id, name: current.name }, to: { id: best.exercise.id, name: best.exercise.name },
      matchScore: +best.score.toFixed(3), alternatives: ranked.map((r) => ({ id: r.exercise.id, name: r.exercise.name, score: +r.score.toFixed(3) })),
    } },
  });
  return { action: 'SWAP' as const, from: current, to: best.exercise, matchScore: best.score, alternatives: ranked.slice(1).map((r) => r.exercise) };
}
