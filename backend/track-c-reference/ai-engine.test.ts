import { describe, it, expect } from 'vitest';
import { cosine, selectCandidates } from '../src/services/similarityService';
import { applyGuardrails, LIMITS } from '../src/services/guardrailService';
import { evaluate, SessionHistory } from '../src/services/feedbackEngine';
import type { ExerciseRow, MicrocyclePlan } from '../src/types/ai';

const MUSCLES = ['chest','back','shoulders','biceps','triceps','quads','hamstrings','glutes','calves','core'];
const EQ = ['bodyweight','dumbbells','barbell'];
const ex = (id: number, primary = 'chest', difficulty = 1, equipment = 'dumbbells'): ExerciseRow => ({
  id, name: `Ex${id}`, primaryMuscle: primary, secondaryMuscles: [], equipment, difficulty,
  goalTags: ['hypertrophy'], movementPattern: 'isolation', stressedJoints: [],
});
const catalog = Array.from({ length: 30 }, (_, i) => ex(i + 1, MUSCLES[i % 10], 1 + (i % 2), EQ[i % 3]));

describe('Stage 1 – similarity', () => {
  it('cosine basics', () => {
    expect(cosine([1, 0], [0, 1])).toBe(0);
    expect(cosine([1, 2], [2, 4])).toBeCloseTo(1, 6);
    expect(cosine([0, 0], [1, 1])).toBe(0);
  });
  it('hard-filters equipment and difficulty, respects limit', () => {
    const r = selectCandidates(catalog, { goal: 'hypertrophy', experience: 'beginner', equipment: ['dumbbells'], daysPerWeek: 3, availableDays: [1, 3, 5], age: 25 }, { limit: 12 });
    expect(r.length).toBeLessThanOrEqual(12);
    expect(r.every((s) => s.exercise.equipment !== 'barbell' && s.exercise.difficulty <= 1)).toBe(true);
  });
  it('throws when the valid pool is too small', () => {
    expect(() => selectCandidates(catalog.slice(0, 3), { goal: 'strength', experience: 'beginner', equipment: ['dumbbells'], daysPerWeek: 3, availableDays: [1, 3, 5], age: 25 })).toThrow();
  });
});

describe('Stage 3 – guardrails', () => {
  const map = new Map(catalog.map((e) => [e.id, e]));
  const base = { tier: 'beginner' as const, goal: 'hypertrophy' as const, exercises: map, daysPerWeek: 3, availableDays: [1, 2, 3, 5] };
  const mk = (day: number, ids: number[], sets = 3) => ({ dayOfWeek: day, title: `D${day}`, focus: 'x', exercises: ids.map((id) => ({ exerciseId: id, sets, repsMin: 8, repsMax: 12, restSeconds: 90 })) });

  it('clamps beginner volume to the session cap', () => {
    const plan: MicrocyclePlan = { rationale: 'ok', sessions: [mk(1, [1, 3, 5, 7, 9, 11], 5)] };
    const r = applyGuardrails(plan, base);
    const total = r.plan.sessions[0].exercises.reduce((a, e) => a + e.sets, 0);
    expect(total).toBeLessThanOrEqual(LIMITS.beginner.maxSetsPerSession);
    expect(r.checks.find((c) => c.rule === 'G5_SESSION_VOLUME_CAP')!.status).toBe('CLAMPED');
    expect(r.passed).toBe(true);
  });
  it('rejects same primary muscle on consecutive days', () => {
    const chest = [1, 11, 21];  // ids with primaryMuscle chest (i % 10 === 0)
    const plan: MicrocyclePlan = { rationale: 'ok', sessions: [mk(1, chest), mk(2, chest)] };
    const r = applyGuardrails(plan, base);
    expect(r.checks.find((c) => c.rule === 'G6_RECOVERY_48H')!.status).toBe('REJECTED');
    expect(r.passed).toBe(false);
  });
  it('rejects unverified exercise IDs (hallucination)', () => {
    const r = applyGuardrails({ rationale: 'ok', sessions: [mk(1, [1, 3, 99])] }, base);
    expect(r.passed).toBe(false);
    expect(r.checks[0].rule).toBe('G1_VERIFIED_EXERCISE_IDS');
  });
  it('rejects medical claims', () => {
    const r = applyGuardrails({ rationale: 'This plan will cure your back pain', sessions: [mk(1, [1, 3, 5])] }, base);
    expect(r.checks.find((c) => c.rule === 'G7_NO_MEDICAL_CLAIMS')!.status).toBe('REJECTED');
  });
});

describe('Closed-loop feedback engine', () => {
  const NOW = new Date('2026-12-20T12:00:00Z');
  const day = (n: number) => new Date(Date.UTC(2026, 11, n));
  const sess = (id: number, d: number, status: SessionHistory['status'], sets: { w: number; r: number; rpe: number }[] = [], exId = 1): SessionHistory => ({
    sessionId: id, planId: 1, scheduledDate: day(d), weekNumber: 1, focus: 'Upper', status,
    exercises: [{ exerciseId: exId, repsMin: 5, repsMax: 8, targetSets: 3, logs: sets.map((s) => ({ weightKg: s.w, reps: s.r, rpe: s.rpe })) }],
  });
  const ok = [{ w: 60, r: 8, rpe: 7 }, { w: 60, r: 8, rpe: 7 }];

  it('HIGH_FATIGUE → 15% deload after 2 sessions with avg RPE ≥ 9.5', () => {
    const hot = [{ w: 60, r: 8, rpe: 9.5 }, { w: 60, r: 7, rpe: 10 }];
    const p = evaluate([sess(1, 10, 'COMPLETED', hot), sess(2, 12, 'COMPLETED', hot)], NOW);
    expect(p[0].code).toBe('HIGH_FATIGUE');
    expect(p[0].action).toBe('DELOAD');
    expect(p[0].params.pct).toBe(15);
  });
  it('MISSED_STREAK after 2 consecutive misses (past SCHEDULED counts as missed)', () => {
    const p = evaluate([sess(1, 10, 'COMPLETED', ok), sess(2, 12, 'SCHEDULED'), sess(3, 14, 'MISSED')], NOW);
    expect(p.map((x) => x.code)).toContain('MISSED_STREAK');
  });
  it('PLATEAU when e1RM is flat across 3 sessions', () => {
    const flat = [{ w: 100, r: 5, rpe: 8 }];
    const p = evaluate([sess(1, 8, 'COMPLETED', flat), sess(2, 10, 'COMPLETED', flat), sess(3, 12, 'COMPLETED', flat)], NOW);
    expect(p.map((x) => x.code)).toContain('PLATEAU');
  });
  it('FAILED_REPS when ≥50% of sets are under repsMin twice in a row', () => {
    const fail = [{ w: 80, r: 3, rpe: 9 }, { w: 80, r: 4, rpe: 9 }];
    const p = evaluate([sess(1, 10, 'COMPLETED', fail), sess(2, 12, 'COMPLETED', fail)], NOW);
    expect(p.map((x) => x.code)).toContain('FAILED_REPS');
  });
  it('no proposal for healthy training', () => {
    expect(evaluate([sess(1, 10, 'COMPLETED', ok), sess(2, 12, 'COMPLETED', ok)], NOW)).toEqual([]);
  });
});
