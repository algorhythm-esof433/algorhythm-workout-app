// Exercise similarity shared by Quick Pivot (routes/tracker.routes.ts) and the plateau swap of the
// feedback loop (services/adaptationService.ts).
export const exerciseFields = {
  id: true, name: true, primaryMuscle: true, secondaryMuscles: true, movementPattern: true, equipment: true,
  difficultyTier: true, contraindications: true, instructions: true, videoUrl: true, featureVector: true,
} as const;
export type Ex = { id: string; primaryMuscle: string; secondaryMuscles: string[]; movementPattern: string; difficultyTier: number; featureVector: number[] };

const cosine = (a: number[], b: number[]) => {
  let dot = 0, na = 0, nb = 0;
  for (let i = 0; i < a.length; i++) { dot += a[i]! * b[i]!; na += a[i]! ** 2; nb += b[i]! ** 2; }
  return na && nb ? dot / Math.sqrt(na * nb) : 0;
};
// Structural vector: muscles (primary 1, secondary 0.5), movement pattern, difficulty.
function structural(a: Ex, b: Ex): [number[], number[]] {
  const keys = [...new Set([a.primaryMuscle, b.primaryMuscle, ...a.secondaryMuscles, ...b.secondaryMuscles, `P:${a.movementPattern}`, `P:${b.movementPattern}`])];
  const vec = (e: Ex) => [...keys.map((k) => (k === e.primaryMuscle ? 1 : k === `P:${e.movementPattern}` ? 1 : e.secondaryMuscles.includes(k) ? 0.5 : 0)), e.difficultyTier / 3];
  return [vec(a), vec(b)];
}
// Half the seed's feature vector (when both have one of the same size), half the structural vector,
// so two movements for the same muscle still differ by pattern and difficulty.
export const score = (a: Ex, b: Ex) => {
  const s = cosine(...structural(a, b));
  const f = a.featureVector.length && a.featureVector.length === b.featureVector.length ? cosine(a.featureVector, b.featureVector) : s;
  return Math.round(((s + f) / 2) * 100) / 100;
};

