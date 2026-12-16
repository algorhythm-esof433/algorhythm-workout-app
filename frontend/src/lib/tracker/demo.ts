// Demo data generator. Used only when the backend endpoints are not reachable
// (or NEXT_PUBLIC_DEMO=1), so the screens can be shown and recorded without a server.
// Everything is generated relative to "today", so the demo always looks current.

import { CATALOG, byId } from "./catalog";
import type {
  BodyMetric, Exercise, HistorySession, MetricsResponse, PivotReason, PivotResult,
  PlannedExercise, SetLog, WorkoutSessionDetail,
} from "./types";

type Row = [exerciseId: string, sets: number, reps: string, weight: number, rpe: number, rest: number];

export const TEMPLATES: Record<string, { title: string; rows: Row[] }> = {
  "upper-a": {
    title: "Upper Body A",
    rows: [
      ["ex-bench", 4, "6-8", 70, 8, 150],
      ["ex-row", 4, "8-10", 60, 8, 120],
      ["ex-db-ohp", 3, "8-12", 18, 8, 90],
      ["ex-lat", 3, "10-12", 55, 8, 90],
      ["ex-pushdown", 3, "12-15", 25, 8.5, 60],
    ],
  },
  "lower-a": {
    title: "Lower Body A",
    rows: [
      ["ex-squat", 4, "5-7", 85, 8, 180],
      ["ex-rdl", 3, "8-10", 75, 8, 150],
      ["ex-legpress", 3, "10-12", 140, 8, 120],
      ["ex-leg-curl", 3, "12-15", 40, 8.5, 75],
      ["ex-calf", 4, "12-15", 50, 8.5, 60],
    ],
  },
  "upper-b": {
    title: "Upper Body B",
    rows: [
      ["ex-incline-db", 4, "8-10", 24, 8, 120],
      ["ex-pullup", 4, "6-10", 0, 8, 120],
      ["ex-cable-row", 3, "10-12", 55, 8, 90],
      ["ex-lateral", 3, "12-15", 8, 8.5, 60],
      ["ex-db-curl", 3, "10-12", 12, 8.5, 60],
    ],
  },
};

// Same three sessions the calendar shows as mock data this week (ids "1", "2", "3").
const WEEK_PLAN: { template: keyof typeof TEMPLATES; dayOffset: number }[] = [
  { template: "upper-a", dayOffset: 0 },
  { template: "lower-a", dayOffset: 2 },
  { template: "upper-b", dayOffset: 4 },
];
const WEEKS_BACK = 8;
const MISSED = new Set(["-5:1", "-2:2"]); // two missed workouts, so adherence is realistic

// ---------- helpers ----------
function rng(seedText: string) {
  let a = 0;
  for (const c of seedText) a = (a * 31 + c.charCodeAt(0)) | 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function mondayOf(d = new Date()) {
  const m = new Date(d);
  m.setHours(12, 0, 0, 0);
  m.setDate(m.getDate() - ((m.getDay() + 6) % 7));
  return m;
}
const addDays = (d: Date, n: number) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const roundTo = (v: number, step: number) => Math.round(v / step) * step;
export const parseReps = (r: string) => {
  const [a, b] = r.split("-").map((n) => parseInt(n, 10));
  return { min: a || 0, max: b || a || 0 };
};

/** Weight progression: about +1.7 % per week across the 8 weeks of history. */
function weightFor(ex: Exercise, base: number, weekIndex: number) {
  if (base === 0) return 0;
  const step = ex.equipment === "DUMBBELL" ? 1 : 2.5;
  return roundTo(base * (0.88 + 0.017 * weekIndex), step);
}

function sessionId(week: number, k: number) {
  return week === 0 ? String(k + 1) : `h${week}-${k}`;
}
export function templateForSession(id: string): keyof typeof TEMPLATES {
  const direct = { "1": "upper-a", "2": "lower-a", "3": "upper-b" }[id];
  if (direct) return direct as keyof typeof TEMPLATES;
  const m = /^h-?\d+-(\d)$/.exec(id);
  if (m) return WEEK_PLAN[+m[1]]?.template ?? "upper-a";
  return "upper-a";
}

// ---------- history ----------
export function demoHistory(): HistorySession[] {
  const out: HistorySession[] = [];
  const thisMonday = mondayOf();
  for (let w = -WEEKS_BACK; w <= 0; w++) {
    WEEK_PLAN.forEach((p, k) => {
      const tpl = TEMPLATES[p.template];
      const date = addDays(thisMonday, w * 7 + p.dayOffset);
      const id = sessionId(w, k);
      if (w === 0) {
        out.push({ id, title: tpl.title, scheduledDate: date.toISOString(), status: "SCHEDULED", logs: [] });
        return;
      }
      if (MISSED.has(`${w}:${k}`)) {
        out.push({ id, title: tpl.title, scheduledDate: date.toISOString(), status: "SKIPPED", logs: [] });
        return;
      }
      const r = rng(id);
      const weekIndex = w + WEEKS_BACK; // 0..7
      const logs: SetLog[] = [];
      for (const [exId, sets, reps, base, rpe] of tpl.rows) {
        const ex = byId(exId)!;
        const { min, max } = parseReps(reps);
        for (let s = 1; s <= sets; s++) {
          const fatigue = s >= 3 ? 1 : 0;
          const actualReps = Math.max(min, max - fatigue - (r() < 0.4 ? 1 : 0));
          const actualRpe = Math.min(10, roundTo(rpe - 0.5 + (s - 1) * 0.5 + (r() < 0.3 ? 0.5 : 0), 0.5));
          logs.push({
            exerciseId: exId, setNumber: s, actualWeight: weightFor(ex, base, weekIndex),
            actualReps: base === 0 ? actualReps + Math.floor(weekIndex / 3) : actualReps,
            actualRpe, loggedAt: date.toISOString(),
          });
        }
      }
      out.push({ id, title: tpl.title, scheduledDate: date.toISOString(), status: "COMPLETED", completedAt: date.toISOString(), logs });
    });
  }
  return out;
}

export function demoMetrics(): MetricsResponse {
  const r = rng("body");
  const thisMonday = mondayOf();
  const metrics: BodyMetric[] = [];
  for (let w = -WEEKS_BACK; w <= 0; w++) {
    const i = w + WEEKS_BACK;
    metrics.push({ recordedAt: addDays(thisMonday, w * 7).toISOString(), weightKg: +(78.6 - 0.31 * i + (r() - 0.5) * 0.6).toFixed(1) });
  }
  return { heightCm: 178, metrics };
}

// ---------- session detail ----------
export function demoSession(id: string): WorkoutSessionDetail {
  const key = templateForSession(id);
  const tpl = TEMPLATES[key];
  const fromHistory = demoHistory().find((s) => s.id === id);
  const weekIndex = WEEKS_BACK; // this week's targets
  const plannedExercises: PlannedExercise[] = tpl.rows.map(([exId, sets, reps, base, rpe, rest], i) => {
    const exercise = byId(exId)!;
    return {
      id: `${id}-pe${i + 1}`, exerciseId: exId, exercise, orderIndex: i, targetSets: sets, targetReps: reps,
      targetWeight: base === 0 ? null : weightFor(exercise, base, weekIndex), targetRpe: rpe, restSeconds: rest,
    };
  });
  return {
    id, title: tpl.title,
    scheduledDate: fromHistory?.scheduledDate ?? new Date().toISOString(),
    status: "SCHEDULED", plannedExercises,
  };
}

/** Last logged sets for each exercise (powers the "ghost previous set" placeholders). */
export function lastSetsFrom(history: HistorySession[], exerciseIds: string[], excludeSessionId?: string) {
  const done = history
    .filter((s) => s.status === "COMPLETED" && s.id !== excludeSessionId)
    .sort((a, b) => +new Date(b.completedAt ?? b.scheduledDate) - +new Date(a.completedAt ?? a.scheduledDate));
  const out: Record<string, SetLog[]> = {};
  for (const exId of exerciseIds) {
    const s = done.find((h) => h.logs.some((l) => l.exerciseId === exId));
    if (s) out[exId] = s.logs.filter((l) => l.exerciseId === exId).sort((a, b) => a.setNumber - b.setNumber);
  }
  return out;
}

// ---------- Quick Pivot (same ranking rules as backend/src/services/pivotService.ts) ----------
const jaccard = (a: string[], b: string[]) => {
  const A = new Set(a), B = new Set(b);
  const inter = [...A].filter((x) => B.has(x)).length;
  const uni = new Set([...A, ...B]).size;
  return uni === 0 ? 1 : inter / uni;
};

export function rankAlternatives(current: Exercise, excludeIds: string[], reason: PivotReason, pool: Exercise[] = CATALOG) {
  const joints = current.stressedJoints ?? [];
  return pool
    .filter((e) => e.id !== current.id && !excludeIds.includes(e.id) && e.primaryMuscle === current.primaryMuscle)
    .filter((e) => reason !== "EQUIPMENT_TAKEN" || e.equipment !== current.equipment)
    .filter((e) => reason !== "JOINT_DISCOMFORT" || !(e.stressedJoints ?? []).some((j) => joints.includes(j)))
    .map((exercise) => ({
      exercise,
      score:
        0.45 * (exercise.movementPattern === current.movementPattern ? 1 : 0) +
        0.3 * jaccard(exercise.secondaryMuscles, current.secondaryMuscles) +
        0.25 * (1 - Math.abs(exercise.difficultyTier - current.difficultyTier) / 2) -
        (reason === "JOINT_DISCOMFORT" ? 0.05 * (exercise.stressedJoints ?? []).length : 0),
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);
}

export function demoPivot(current: Exercise, excludeIds: string[], reason: PivotReason, pool: Exercise[] = CATALOG): PivotResult {
  if (reason === "SHORT_ON_TIME") return { action: "TRIM" };
  const ranked = rankAlternatives(current, excludeIds, reason, pool);
  if (!ranked.length) return { action: "SWAP", alternatives: [] };
  return { action: "SWAP", to: ranked[0].exercise, matchScore: ranked[0].score, alternatives: ranked };
}
