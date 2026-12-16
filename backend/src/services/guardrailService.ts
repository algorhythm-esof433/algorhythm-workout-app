// Stage 3: deterministic physiological rules applied before anything is saved.
import type { Level } from "./similarityService.ts";

export const MAX_SETS_PER_SESSION: Record<Level, number> = { BEGINNER: 16, INTERMEDIATE: 22, ADVANCED: 28 };
export const MIN_REST_SECONDS = 60;
export const MIN_RECOVERY_DAYS = 2; // 48 hours between sessions hitting the same primary muscle

export interface PlanItem { exerciseId: string; primaryMuscle: string; sets: number; reps: string; rest: number; rpe: number }

export function applyGuardrails(title: string, items: PlanItem[], level: Level, log: string[]): void {
  for (const it of items) it.rest = Math.max(it.rest, MIN_REST_SECONDS);
  const total = () => items.reduce((s, i) => s + i.sets, 0);
  const before = total(), max = MAX_SETS_PER_SESSION[level];
  while (total() > max) {
    const biggest = items.reduce((a, b) => (b.sets > a.sets ? b : a));
    if (biggest.sets <= 2) break;
    biggest.sets--;
  }
  if (total() < before) log.push(`${title}: clamped ${before} to ${total()} sets (max ${max} for ${level})`);
}

export function checkRecovery(sessions: { title: string; day: number; muscles: string[] }[], log: string[]): boolean {
  let ok = true;
  for (let i = 0; i < sessions.length; i++)
    for (let j = i + 1; j < sessions.length; j++) {
      const a = sessions[i]!, b = sessions[j]!;
      if (Math.abs(a.day - b.day) < MIN_RECOVERY_DAYS && a.muscles.some((m) => b.muscles.includes(m))) {
        ok = false;
        log.push(`Recovery warning: ${a.title} and ${b.title} train the same muscle less than 48h apart`);
      }
    }
  return ok;
}
