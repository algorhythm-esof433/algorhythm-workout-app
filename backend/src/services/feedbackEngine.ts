/**
 * FR6 closed-loop evaluator (Track C, ported to the UUID schema).
 * Pure and deterministic: reads the logged sessions of the active plan and finds problems.
 * The rules decide WHETHER to adapt; a language model may only pick among safe swap candidates
 * (adaptationService.ts), and only when OPENAI_API_KEY is set.
 */
export const THRESHOLDS = {
  missedStreak: 2,          // consecutive missed or skipped sessions
  missedVolumePct: 10,
  fatigueRpe: 9.5,          // average RPE per session …
  fatigueSessions: 2,       // … in this many consecutive completed sessions
  deloadPct: 15,
  failedSetShare: 0.5,      // at least half the sets below the minimum target reps …
  failedSessions: 2,        // … in this many consecutive sessions of the same exercise
  reduceLoadPct: 10,
  plateauSessions: 3,
  plateauMinGainPct: 1,     // under 1% estimated-1RM gain across the window = plateau
  epleyRepCap: 12,
};

export type SessionStatus = "SCHEDULED" | "COMPLETED" | "MISSED" | "SKIPPED";
export interface SetLog { weightKg: number; reps: number; rpe: number | null }
export interface ExerciseHistory { exerciseId: string; repsMin: number; logs: SetLog[] }
export interface SessionHistory { sessionId: string; scheduledDate: Date; status: SessionStatus; exercises: ExerciseHistory[] }
export type ProposalCode = "HIGH_FATIGUE" | "MISSED_STREAK" | "FAILED_REPS" | "PLATEAU";
export type ProposalAction = "DELOAD" | "REDUCE_VOLUME" | "REDUCE_LOAD" | "SWAP_EXERCISE";
export interface Proposal {
  code: ProposalCode; action: ProposalAction; dedupeKey: string;
  trigger: string; rationale: string;
  params: Record<string, number | string>; evidence: Record<string, unknown>;
}

const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
const r1 = (n: number) => Math.round(n * 10) / 10;
const startOfDayUTC = (d: Date) => Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());

/** A scheduled session whose day has passed counts as missed. */
export function effectiveStatus(s: SessionHistory, now: Date): SessionStatus {
  return s.status === "SCHEDULED" && s.scheduledDate.getTime() < startOfDayUTC(now) ? "MISSED" : s.status;
}
const sessionAvgRpe = (s: SessionHistory) => {
  const v = s.exercises.flatMap((e) => e.logs).map((l) => l.rpe).filter((x): x is number => x != null);
  return v.length ? avg(v) : null;
};
const e1rm = (l: SetLog) => (l.weightKg > 0 ? l.weightKg * (1 + Math.min(l.reps, THRESHOLDS.epleyRepCap) / 30) : l.reps);

export function evaluate(history: SessionHistory[], now = new Date()): Proposal[] {
  const T = THRESHOLDS;
  const sorted = [...history].sort((a, b) => a.scheduledDate.getTime() - b.scheduledDate.getTime());
  const resolved = sorted.map((s) => ({ s, st: effectiveStatus(s, now) })).filter((x) => x.st !== "SCHEDULED");
  const completed = resolved.filter((x) => x.st === "COMPLETED").map((x) => x.s);
  const out: Proposal[] = [];

  // R1 high fatigue -> 15% volume deload for the next 7 days
  if (completed.length >= T.fatigueSessions) {
    const last = completed.slice(-T.fatigueSessions);
    const rpes = last.map(sessionAvgRpe);
    if (rpes.every((r) => r != null && r >= T.fatigueRpe)) {
      out.push({
        code: "HIGH_FATIGUE", action: "DELOAD", dedupeKey: `HIGH_FATIGUE:${last[last.length - 1]!.sessionId}`,
        trigger: `${T.fatigueSessions} consecutive sessions with average RPE >= ${T.fatigueRpe}`,
        rationale: `Average RPE was ${rpes.map((r) => r1(r!)).join(" and ")} in your last ${T.fatigueSessions} sessions. Apply a ${T.deloadPct}% volume deload next week?`,
        params: { pct: T.deloadPct, windowDays: 7, sessions: T.fatigueSessions },
        evidence: { sessionIds: last.map((s) => s.sessionId), avgRpe: rpes.map((r) => r1(r!)) },
      });
    }
  }

  // R2 missed streak -> 10% less volume on the next 3 sessions
  let streak = 0;
  for (let i = resolved.length - 1; i >= 0 && resolved[i]!.st !== "COMPLETED"; i--) streak++;
  if (streak >= T.missedStreak) {
    const lastMissed = resolved[resolved.length - 1]!.s;
    out.push({
      code: "MISSED_STREAK", action: "REDUCE_VOLUME", dedupeKey: `MISSED_STREAK:${lastMissed.sessionId}`,
      trigger: `${streak} consecutive missed sessions (threshold ${T.missedStreak})`,
      rationale: `You missed your last ${streak} sessions. Reduce volume ${T.missedVolumePct}% for your next 3 sessions to ease back in?`,
      params: { pct: T.missedVolumePct, sessions: 3, missed: streak },
      evidence: { missedSessionIds: resolved.slice(-streak).map((x) => x.s.sessionId) },
    });
  }

  // R3 failed reps on the same exercise in consecutive sessions -> about 10% less weight
  if (completed.length) {
    const latest = completed[completed.length - 1]!;
    for (const ex of latest.exercises) {
      const appearances = completed.filter((s) => s.exercises.some((e) => e.exerciseId === ex.exerciseId)).slice(-T.failedSessions);
      if (appearances.length < T.failedSessions) continue;
      const shares = appearances.map((s) => {
        const e = s.exercises.find((x) => x.exerciseId === ex.exerciseId)!;
        return e.logs.length ? e.logs.filter((l) => l.reps < e.repsMin).length / e.logs.length : 0;
      });
      if (shares.every((x) => x >= T.failedSetShare)) {
        out.push({
          code: "FAILED_REPS", action: "REDUCE_LOAD", dedupeKey: `FAILED_REPS:${ex.exerciseId}:${latest.sessionId}`,
          trigger: `>= ${T.failedSetShare * 100}% of sets below the minimum target reps in ${T.failedSessions} consecutive sessions`,
          rationale: `You fell short of the target reps on this exercise in ${T.failedSessions} sessions in a row. Lower the working weight by about ${T.reduceLoadPct}%?`,
          params: { exerciseId: ex.exerciseId, pct: T.reduceLoadPct, sessions: T.failedSessions },
          evidence: { failedShare: shares.map(r1), sessionIds: appearances.map((s) => s.sessionId) },
        });
      }
    }
  }

  // R4 plateau (estimated 1RM, Epley) -> swap for a similar exercise
  const ids = new Set(completed.flatMap((s) => s.exercises.map((e) => e.exerciseId)));
  for (const id of ids) {
    const w = completed.filter((s) => s.exercises.some((e) => e.exerciseId === id)).slice(-T.plateauSessions);
    if (w.length < T.plateauSessions) continue;
    const best = w.map((s) => Math.max(0, ...s.exercises.find((e) => e.exerciseId === id)!.logs.map(e1rm)));
    if (best[0]! <= 0) continue;
    const gain = ((best[best.length - 1]! - best[0]!) / best[0]!) * 100;
    if (gain < T.plateauMinGainPct) {
      out.push({
        code: "PLATEAU", action: "SWAP_EXERCISE", dedupeKey: `PLATEAU:${id}:${w[w.length - 1]!.sessionId}`,
        trigger: `Estimated 1RM changed ${r1(gain)}% over ${T.plateauSessions} sessions (< ${T.plateauMinGainPct}%)`,
        rationale: `No measurable progress on this lift across your last ${T.plateauSessions} sessions. Swap it for a similar movement to restart progress?`,
        params: { exerciseId: id, sessions: T.plateauSessions },
        evidence: { bestE1rm: best.map(r1), gainPct: r1(gain), sessionIds: w.map((s) => s.sessionId) },
      });
    }
  }

  const priority: Record<ProposalCode, number> = { HIGH_FATIGUE: 0, MISSED_STREAK: 1, FAILED_REPS: 2, PLATEAU: 3 };
  return out.sort((a, b) => priority[a.code] - priority[b.code]);
}
