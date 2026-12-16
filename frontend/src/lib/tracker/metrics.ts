// Pure calculation helpers for the tracker and analytics screens (no React, easy to test).
import { byId } from "./catalog";
import { mondayOf } from "./demo";
import type { HistorySession, Muscle, SetLog } from "./types";

/** Volume load = Σ sets × reps × weight (bodyweight sets count 0 kg). */
export const volumeOf = (logs: SetLog[]) => logs.reduce((s, l) => s + l.actualWeight * l.actualReps, 0);

export const avgRpe = (logs: SetLog[]) =>
  logs.length ? logs.reduce((s, l) => s + l.actualRpe, 0) / logs.length : 0;

/** Epley estimated one-rep max. */
export const e1rm = (weight: number, reps: number) => (weight > 0 ? weight * (1 + reps / 30) : 0);

export const bestE1rm = (logs: SetLog[]) => logs.reduce((m, l) => Math.max(m, e1rm(l.actualWeight, l.actualReps)), 0);

// ---------- BMI (WHO adult screening categories) ----------
export type BmiBand = "under" | "normal" | "over" | "obese";
export const bmiOf = (weightKg: number, heightCm: number) =>
  heightCm > 0 ? weightKg / Math.pow(heightCm / 100, 2) : 0;
export function bmiBand(bmi: number): BmiBand {
  if (bmi < 18.5) return "under";
  if (bmi < 25) return "normal";
  if (bmi < 30) return "over";
  return "obese";
}
export const BMI_BANDS: { band: BmiBand; from: number; to: number; color: string }[] = [
  { band: "under", from: 14, to: 18.5, color: "#60a5fa" },
  { band: "normal", from: 18.5, to: 25, color: "#16a34a" },
  { band: "over", from: 25, to: 30, color: "#f59e0b" },
  { band: "obese", from: 30, to: 40, color: "#dc2626" },
];

// ---------- weekly aggregates ----------
const weekStart = (iso: string) => mondayOf(new Date(iso)).toISOString().slice(0, 10);

export function weekStarts(weeks: number) {
  const m = mondayOf();
  return Array.from({ length: weeks }, (_, i) => {
    const d = new Date(m);
    d.setDate(d.getDate() - (weeks - 1 - i) * 7);
    return d.toISOString().slice(0, 10);
  });
}

export function weeklyVolume(history: HistorySession[], weeks = 8) {
  const keys = weekStarts(weeks);
  const map = new Map(keys.map((k) => [k, { week: k, volume: 0, sets: 0, rpeSum: 0 }]));
  for (const s of history) {
    if (s.status !== "COMPLETED") continue;
    const row = map.get(weekStart(s.completedAt ?? s.scheduledDate));
    if (!row) continue;
    row.volume += volumeOf(s.logs);
    row.sets += s.logs.length;
    row.rpeSum += s.logs.reduce((a, l) => a + l.actualRpe, 0);
  }
  return keys.map((k) => {
    const r = map.get(k)!;
    return { week: k, volume: Math.round(r.volume), sets: r.sets, avgRpe: r.sets ? +(r.rpeSum / r.sets).toFixed(1) : null };
  });
}

/** Adherence = completed / (completed + missed). Future sessions are "upcoming", not missed. */
export function adherence(history: HistorySession[], now = new Date()) {
  let completed = 0, missed = 0, upcoming = 0;
  const today = new Date(now); today.setHours(0, 0, 0, 0);
  for (const s of history) {
    if (s.status === "COMPLETED") completed++;
    else if (s.status === "SKIPPED" || new Date(s.scheduledDate) < today) missed++;
    else upcoming++;
  }
  const rate = completed + missed ? completed / (completed + missed) : 0;
  return { completed, missed, upcoming, rate };
}

/** Current streak of completed sessions (most recent first, ignoring upcoming ones). */
export function streak(history: HistorySession[], now = new Date()) {
  const today = new Date(now); today.setHours(0, 0, 0, 0); // today's session isn't "missed" until the day is over
  const past = history
    .filter((s) => s.status === "COMPLETED" || s.status === "SKIPPED" || new Date(s.scheduledDate) < today)
    .sort((a, b) => +new Date(b.scheduledDate) - +new Date(a.scheduledDate));
  let n = 0;
  for (const s of past) { if (s.status === "COMPLETED") n++; else break; }
  return n;
}

/** Working sets per primary muscle in the last `weeks` weeks (secondary muscles count half). */
export function setsPerMuscle(history: HistorySession[], weeks = 4) {
  const from = new Date(weekStarts(weeks)[0]);
  const out: Partial<Record<Muscle, number>> = {};
  for (const s of history) {
    if (s.status !== "COMPLETED" || new Date(s.completedAt ?? s.scheduledDate) < from) continue;
    for (const l of s.logs) {
      const ex = byId(l.exerciseId);
      if (!ex) continue;
      out[ex.primaryMuscle] = (out[ex.primaryMuscle] ?? 0) + 1;
      for (const m of ex.secondaryMuscles) out[m] = (out[m] ?? 0) + 0.5;
    }
  }
  return out;
}

/** Best estimated 1RM per week for one exercise (strength trend line). */
export function e1rmTrend(history: HistorySession[], exerciseId: string, weeks = 8) {
  const keys = weekStarts(weeks);
  const best = new Map<string, number>();
  for (const s of history) {
    if (s.status !== "COMPLETED") continue;
    const k = weekStart(s.completedAt ?? s.scheduledDate);
    const v = bestE1rm(s.logs.filter((l) => l.exerciseId === exerciseId));
    if (v > 0) best.set(k, Math.max(best.get(k) ?? 0, v));
  }
  return keys.map((k) => ({ week: k, value: best.has(k) ? +best.get(k)!.toFixed(1) : null }));
}

/** Simple client-side version of the closed-loop rule, used only in demo mode. */
export function localAdaptationNote(logs: SetLog[], lang: "en" | "tr") {
  const rpe = avgRpe(logs);
  if (logs.length && rpe >= 9) {
    return lang === "tr"
      ? `Ortalama RPE ${rpe.toFixed(1)}: yüksek yorgunluk. Bir sonraki benzer antrenmanda hacmi %10–15 azaltmayı öneriyoruz.`
      : `Average RPE ${rpe.toFixed(1)}: high fatigue. We suggest 10–15% less volume next time you do this workout.`;
  }
  if (logs.length && rpe > 0 && rpe <= 7) {
    return lang === "tr"
      ? `Ortalama RPE ${rpe.toFixed(1)}: rahat geçti. Gelecek hafta ağırlığı biraz artırabilirsin.`
      : `Average RPE ${rpe.toFixed(1)}: that felt easy. You can add a little weight next week.`;
  }
  return null;
}

/** The workout to do next: the first open session from today on, else the first open one this week. */
export function nextSession(history: HistorySession[], now = new Date()) {
  const today = new Date(now); today.setHours(0, 0, 0, 0);
  const monday = new Date(today); monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  const open = history
    .filter((s) => s.status !== "COMPLETED" && s.status !== "SKIPPED" && new Date(s.scheduledDate) >= monday)
    .sort((a, b) => +new Date(a.scheduledDate) - +new Date(b.scheduledDate));
  return open.find((s) => new Date(s.scheduledDate) >= today) ?? open[0] ?? null;
}
