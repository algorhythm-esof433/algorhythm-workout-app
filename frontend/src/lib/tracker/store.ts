// Small localStorage helpers: an in-progress workout survives a page refresh,
// and in demo mode finished workouts show up in the analytics screen.
import type { HistorySession, PlannedExercise, SetLog } from "./types";

const DRAFT = (id: string) => `algorhythm.workout.${id}`;
const DONE = "algorhythm.completed";

export interface WorkoutDraft {
  startedAt: string;
  logs: SetLog[];
  plannedExercises?: PlannedExercise[]; // kept when Quick Pivot changed the plan
}

const read = <T,>(k: string): T | null => {
  if (typeof window === "undefined") return null;
  try { const v = localStorage.getItem(k); return v ? (JSON.parse(v) as T) : null; } catch { return null; }
};
const write = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage full or blocked */ } };

export const loadDraft = (id: string) => read<WorkoutDraft>(DRAFT(id));
export const saveDraft = (id: string, d: WorkoutDraft) => write(DRAFT(id), d);
export const clearDraft = (id: string) => { try { localStorage.removeItem(DRAFT(id)); } catch { /* ignore */ } };

export const localCompleted = () => read<HistorySession[]>(DONE) ?? [];
export function addLocalCompleted(s: HistorySession) {
  write(DONE, [...localCompleted().filter((x) => x.id !== s.id), s]);
}

/** Overlay workouts finished in this browser on top of the server/demo history. */
export function mergeHistory(history: HistorySession[]) {
  const local = localCompleted();
  const ids = new Set(local.map((s) => s.id));
  return [...history.filter((s) => !ids.has(s.id)), ...local];
}
