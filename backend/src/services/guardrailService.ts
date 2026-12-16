import { ExerciseRow, GuardrailCheck, Goal, MicrocyclePlan, TIER_LEVEL, Tier } from '../types/ai';

/** STAGE 3 – deterministic physiological guardrails (pure functions → easy to unit-test). */
export const LIMITS: Record<Tier, { maxSetsPerSession: number; maxExercisesPerSession: number; maxSetsPerExercise: number }> = {
  beginner:     { maxSetsPerSession: 16, maxExercisesPerSession: 6,  maxSetsPerExercise: 4 },
  intermediate: { maxSetsPerSession: 22, maxExercisesPerSession: 8,  maxSetsPerExercise: 5 },
  advanced:     { maxSetsPerSession: 28, maxExercisesPerSession: 10, maxSetsPerExercise: 6 },
};
export const BOUNDS = {
  minReps: 1, maxReps: 30,
  minRest: 30, maxRest: 300,
  strengthCompoundMinRest: 120,
  minExercisesPerSession: 3,
  minRecoveryHours: 48,
  minSetsForMuscleStimulus: 2,
};

const FORBIDDEN_CLAIMS =
  /\b(cure[sd]?|diagnos\w*|treat(?:s|ed|ment)?|heal(?:s|ed|ing)?|rehabilitat\w*|prescri\w*|guarantee[sd]?|disease|medical advice|therap\w*)\b/i;
export const containsMedicalClaim = (t: string) => FORBIDDEN_CLAIMS.test(t);

export interface GuardrailContext {
  tier: Tier;
  goal: Goal;
  exercises: Map<number, ExerciseRow>;
  daysPerWeek: number;
  availableDays: number[];
}
export interface GuardrailResult {
  plan: MicrocyclePlan;
  checks: GuardrailCheck[];
  passed: boolean;
  issues: string[];       // REJECTED details – fed back to the LLM on retry
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

export function applyGuardrails(input: MicrocyclePlan, ctx: GuardrailContext): GuardrailResult {
  const plan: MicrocyclePlan = structuredClone(input);
  const checks: GuardrailCheck[] = [];
  const L = LIMITS[ctx.tier];
  const add = (rule: string, status: GuardrailCheck['status'], detail: string) => checks.push({ rule, status, detail });
  const done = (): GuardrailResult => {
    const rejected = checks.filter((c) => c.status === 'REJECTED');
    return { plan, checks, passed: rejected.length === 0, issues: rejected.map((c) => `${c.rule}: ${c.detail}`) };
  };

  // G1 – every exercise ID must be verified (exists in DB candidate set)
  const unknown = [...new Set(plan.sessions.flatMap((s) => s.exercises.map((e) => e.exerciseId)).filter((id) => !ctx.exercises.has(id)))];
  add('G1_VERIFIED_EXERCISE_IDS', unknown.length ? 'REJECTED' : 'PASSED',
    unknown.length ? `Unverified exercise IDs: ${unknown.join(', ')}` : 'All exercise IDs exist in the verified database set');
  if (unknown.length) return done();

  // G2 – schedule shape
  const days = plan.sessions.map((s) => s.dayOfWeek);
  const dupDays = days.length !== new Set(days).size;
  const badDays = days.filter((d) => !ctx.availableDays.includes(d));
  const tooMany = plan.sessions.length > ctx.daysPerWeek;
  const g2 = [dupDays && 'duplicate training days', badDays.length && `days outside availability: ${badDays}`, tooMany && `more than ${ctx.daysPerWeek} sessions/week`].filter(Boolean);
  add('G2_SCHEDULE_WITHIN_AVAILABILITY', g2.length ? 'REJECTED' : 'PASSED', g2.length ? g2.join('; ') : 'Sessions fit the user’s available days');

  // G3 – difficulty ceiling
  const tooHard = plan.sessions.flatMap((s) => s.exercises).filter((e) => ctx.exercises.get(e.exerciseId)!.difficulty > TIER_LEVEL[ctx.tier]);
  add('G3_DIFFICULTY_CEILING', tooHard.length ? 'REJECTED' : 'PASSED',
    tooHard.length ? `${tooHard.length} exercise(s) above ${ctx.tier} level` : `All exercises ≤ ${ctx.tier} level`);

  // G4 – per-exercise bounds (clamp)
  let g4 = 0;
  for (const s of plan.sessions) for (const e of s.exercises) {
    const ex = ctx.exercises.get(e.exerciseId)!;
    const before = JSON.stringify([e.sets, e.repsMin, e.repsMax, e.restSeconds]);
    e.sets = clamp(Math.round(e.sets), 1, L.maxSetsPerExercise);
    e.repsMin = clamp(Math.round(e.repsMin), BOUNDS.minReps, BOUNDS.maxReps);
    e.repsMax = clamp(Math.round(e.repsMax), e.repsMin, BOUNDS.maxReps);
    const minRest = ctx.goal === 'strength' && ex.movementPattern !== 'isolation' ? BOUNDS.strengthCompoundMinRest : BOUNDS.minRest;
    e.restSeconds = clamp(Math.round(e.restSeconds), minRest, BOUNDS.maxRest);
    if (before !== JSON.stringify([e.sets, e.repsMin, e.repsMax, e.restSeconds])) g4++;
  }
  add('G4_SET_REP_REST_BOUNDS', g4 ? 'CLAMPED' : 'PASSED', g4 ? `${g4} exercise prescription(s) clamped into safe bounds` : 'All sets/reps/rest within bounds');

  // G5 – per-session volume cap
  const g5: string[] = [];
  for (const s of plan.sessions) {
    const orig = `${s.exercises.length} ex / ${sum(s.exercises.map((e) => e.sets))} sets`;
    let changed = false;
    if (s.exercises.length > L.maxExercisesPerSession) { s.exercises.length = L.maxExercisesPerSession; changed = true; }
    while (sum(s.exercises.map((e) => e.sets)) > L.maxSetsPerSession && s.exercises.length) {
      const idx = [...s.exercises.keys()].reverse().find((i) => s.exercises[i].sets > 2);
      if (idx === undefined) s.exercises.pop(); else s.exercises[idx].sets -= 1;
      changed = true;
    }
    if (changed) g5.push(`"${s.title}": ${orig} → ${s.exercises.length} ex / ${sum(s.exercises.map((e) => e.sets))} sets (cap ${L.maxSetsPerSession})`);
  }
  add('G5_SESSION_VOLUME_CAP', g5.length ? 'CLAMPED' : 'PASSED', g5.length ? g5.join(' | ') : `All sessions ≤ ${L.maxSetsPerSession} working sets`);

  const thin = plan.sessions.filter((s) => s.exercises.length < BOUNDS.minExercisesPerSession);
  add('G5b_MIN_EXERCISES', thin.length ? 'REJECTED' : 'PASSED',
    thin.length ? `Sessions with < ${BOUNDS.minExercisesPerSession} exercises: ${thin.map((s) => s.title).join(', ')}` : 'Every session has enough exercises');

  // G6 – ≥48 h before the same primary muscle is trained again (week treated as cyclic)
  const trained = (s: MicrocyclePlan['sessions'][number]) => {
    const m = new Map<string, number>();
    s.exercises.forEach((e) => { const p = ctx.exercises.get(e.exerciseId)!.primaryMuscle; m.set(p, (m.get(p) ?? 0) + e.sets); });
    return new Set([...m].filter(([, n]) => n >= BOUNDS.minSetsForMuscleStimulus).map(([k]) => k));
  };
  const g6: string[] = [];
  for (let i = 0; i < plan.sessions.length; i++) for (let j = i + 1; j < plan.sessions.length; j++) {
    const a = plan.sessions[i], b = plan.sessions[j];
    if (a.dayOfWeek === b.dayOfWeek) continue;
    const gap = (((b.dayOfWeek - a.dayOfWeek) % 7) + 7) % 7 * 24;
    const hours = Math.min(gap, 168 - gap);
    if (hours >= BOUNDS.minRecoveryHours) continue;
    const ta = trained(a);
    const shared = [...trained(b)].filter((m) => ta.has(m));
    if (shared.length) g6.push(`${shared.join('/')} trained in "${a.title}" and "${b.title}" only ${hours}h apart`);
  }
  add('G6_RECOVERY_48H', g6.length ? 'REJECTED' : 'PASSED', g6.length ? g6.join('; ') : `≥ ${BOUNDS.minRecoveryHours}h between sessions hitting the same primary muscle`);

  // G7 – no medical claims in any free text
  const texts = [plan.rationale, ...plan.sessions.flatMap((s) => [s.title, s.focus])];
  const hit = texts.find(containsMedicalClaim);
  add('G7_NO_MEDICAL_CLAIMS', hit ? 'REJECTED' : 'PASSED', hit ? `Medical/guarantee wording detected: "${hit.slice(0, 80)}"` : 'No medical claims in generated text');

  return done();
}
