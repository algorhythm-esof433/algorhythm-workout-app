import {
  AiUserProfile, EQUIPMENT, ExerciseRow, GOALS, MUSCLES, ScoredExercise, TIER_LEVEL,
} from '../types/ai';

/**
 * STAGE 1 – Hybrid pre-filter.
 *   1. Rule-based HARD filter  : equipment the user owns, difficulty <= experience tier.
 *   2. Content-based SOFT rank : cosine similarity between user vector and exercise vector.
 *   3. Coverage guarantee      : at least `perMuscleMin` exercises per primary muscle, so the
 *                                LLM never receives a pool that is 100% chest.
 *
 * Vector layout (length 15):  [10 muscles | 4 goals | 1 difficulty]
 * Segment weights make the goal and level matter as much as muscle coverage.
 */
const W_MUSCLE = 1, W_GOAL = 2.5, W_DIFF = 2;
export const MIN_POOL = 8;

export function expandEquipment(owned: string[]): Set<string> {
  const s = new Set(owned.map((e) => e.toLowerCase()));
  if (s.has('full_gym')) EQUIPMENT.forEach((e) => s.add(e));
  s.add('bodyweight'); // everyone owns their body
  return s;
}

export function cosine(a: number[], b: number[]): number {
  if (a.length !== b.length) throw new Error('Vector length mismatch');
  let dot = 0, na = 0, nb = 0;
  for (let i = 0; i < a.length; i++) { dot += a[i] * b[i]; na += a[i] ** 2; nb += b[i] ** 2; }
  return na === 0 || nb === 0 ? 0 : dot / (Math.sqrt(na) * Math.sqrt(nb));
}

export function exerciseVector(e: ExerciseRow): number[] {
  const muscles = MUSCLES.map((m) => (m === e.primaryMuscle ? 1 : e.secondaryMuscles.includes(m) ? 0.5 : 0) * W_MUSCLE);
  const goals = GOALS.map((g) => (e.goalTags.includes(g) ? 1 : 0) * W_GOAL);
  return [...muscles, ...goals, (e.difficulty / 3) * W_DIFF];
}

export function userVector(p: AiUserProfile): number[] {
  const muscles = MUSCLES.map(() => 1 * W_MUSCLE); // full-body emphasis; coverage step enforces balance
  const goals = GOALS.map((g) => (g === p.goal ? 1 : 0) * W_GOAL);
  return [...muscles, ...goals, (TIER_LEVEL[p.experience] / 3) * W_DIFF];
}

export function selectCandidates(
  all: ExerciseRow[],
  profile: AiUserProfile,
  opts: { limit?: number; perMuscleMin?: number } = {},
): ScoredExercise[] {
  const limit = opts.limit ?? 24;
  const perMuscleMin = opts.perMuscleMin ?? 2;
  const owned = expandEquipment(profile.equipment);
  const level = TIER_LEVEL[profile.experience];

  const pool = all.filter((e) => owned.has(e.equipment) && e.difficulty <= level);
  if (pool.length < MIN_POOL) {
    throw new Error(`Only ${pool.length} valid exercises for this profile (need ≥ ${MIN_POOL}). Seed more exercises.`);
  }

  const uv = userVector(profile);
  const scored = pool
    .map((exercise) => ({ exercise, score: cosine(uv, exerciseVector(exercise)) }))
    .sort((a, b) => b.score - a.score);

  const chosen = new Map<number, ScoredExercise>();
  for (const m of MUSCLES) {
    scored.filter((s) => s.exercise.primaryMuscle === m).slice(0, perMuscleMin)
      .forEach((s) => chosen.set(s.exercise.id, s));
  }
  for (const s of scored) {
    if (chosen.size >= limit) break;
    chosen.set(s.exercise.id, s);
  }
  return [...chosen.values()].sort((a, b) => b.score - a.score);
}
