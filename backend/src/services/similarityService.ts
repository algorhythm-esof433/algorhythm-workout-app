// Stage 1: hard filters happen in aiPlanService; this ranks what is left by cosine similarity.
export const MUSCLES = ["CHEST", "BACK", "SHOULDERS", "BICEPS", "TRICEPS", "QUADS", "HAMSTRINGS", "GLUTES", "CALVES", "CORE"] as const;
export const EQUIPMENT = ["BODYWEIGHT", "DUMBBELL", "BARBELL", "CABLE", "MACHINE"] as const;
export const UPPER = ["CHEST", "BACK", "SHOULDERS", "BICEPS", "TRICEPS"];
export const LOWER = ["QUADS", "HAMSTRINGS", "GLUTES", "CALVES", "CORE"];
export const FULL = ["QUADS", "CHEST", "BACK", "HAMSTRINGS", "SHOULDERS", "GLUTES"];
export const levelNum = { BEGINNER: 1, INTERMEDIATE: 2, ADVANCED: 3 } as const;
export type Level = keyof typeof levelNum;
export const COMPOUND = new Set(["SQUAT", "HINGE", "HORIZONTAL_PUSH", "HORIZONTAL_PULL", "VERTICAL_PUSH", "VERTICAL_PULL", "LUNGE"]);

// Vector layout: [5 equipment one-hot, tier/3, compound flag, 10 muscle one-hot]
export function exerciseVector(e: { primaryMuscle: string; equipment: string; difficultyTier: number; movementPattern: string }): number[] {
  return [
    ...EQUIPMENT.map((q) => (q === e.equipment ? 1 : 0)),
    e.difficultyTier / 3,
    COMPOUND.has(e.movementPattern) ? 1 : 0,
    ...MUSCLES.map((m) => (m === e.primaryMuscle ? 1 : 0)),
  ];
}

export function targetVector(u: { equipment: string[]; level: Level; goal: string }, muscles: string[]): number[] {
  const have = new Set(["BODYWEIGHT", ...u.equipment]);
  const compoundPref = u.goal === "STRENGTH" ? 1 : u.goal === "HYPERTROPHY" ? 0.7 : 0.5;
  return [
    ...EQUIPMENT.map((q) => (have.has(q) ? 1 : 0)),
    levelNum[u.level] / 3,
    compoundPref,
    ...MUSCLES.map((m) => (muscles.includes(m) ? 1 : 0)),
  ];
}

export function cosine(a: number[], b: number[]): number {
  let dot = 0, na = 0, nb = 0;
  for (let i = 0; i < a.length; i++) {
    const x = a[i] ?? 0, y = b[i] ?? 0;
    dot += x * y; na += x * x; nb += y * y;
  }
  return na && nb ? dot / Math.sqrt(na * nb) : 0;
}

export function topExercises<T extends { primaryMuscle: string; equipment: string; difficultyTier: number; movementPattern: string }>(
  pool: T[], target: number[], n: number,
): { e: T; score: number }[] {
  return pool
    .map((e) => ({ e, score: cosine(exerciseVector(e), target) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, n);
}
