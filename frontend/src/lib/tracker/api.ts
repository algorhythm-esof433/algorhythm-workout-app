// Data access for the Gym-Floor Tracker, Library and Analytics screens.
// Every call tries the real endpoint first (see docs/api-contracts.md). If the backend
// is not running, or NEXT_PUBLIC_DEMO=1, it falls back to demo data and reports
// source: "demo", so the UI can show a small "demo data" badge.
import { api } from "@/lib/apiClient";
import { CATALOG } from "./catalog";
import { demoHistory, demoMetrics, demoPivot, demoSession, lastSetsFrom } from "./demo";
import { mergeHistory } from "./store";
import type {
  CompleteResponse, Exercise, HistorySession, MetricsResponse, PivotReason, PivotResult,
  SetLog, Source, WorkoutSessionDetail,
} from "./types";

const DEMO = process.env.NEXT_PUBLIC_DEMO === "1";

async function withFallback<T>(call: () => Promise<T>, demo: () => T): Promise<{ data: T; source: Source }> {
  if (DEMO) return { data: demo(), source: "demo" };
  try {
    return { data: await call(), source: "api" };
  } catch {
    return { data: demo(), source: "demo" };
  }
}

// GET /api/exercises?q=&muscle=&equipment=&difficulty=  -> { exercises: Exercise[] }
export function getExercises() {
  return withFallback(
    async () => (await api<{ exercises: Exercise[] }>("/api/exercises")).exercises,
    () => CATALOG,
  );
}

// GET /api/sessions/:id  -> { session: WorkoutSessionDetail }
export function getSession(id: string) {
  return withFallback(
    async () => (await api<{ session: WorkoutSessionDetail }>(`/api/sessions/${encodeURIComponent(id)}`)).session,
    () => demoSession(id),
  );
}

// GET /api/sessions/history?weeks=8  -> { sessions: HistorySession[] }
export async function getHistory(weeks = 8) {
  const r = await withFallback(
    async () => (await api<{ sessions: HistorySession[] }>(`/api/sessions/history?weeks=${weeks}`)).sessions,
    demoHistory,
  );
  return { ...r, data: r.source === "demo" ? mergeHistory(r.data) : r.data };
}

// GET /api/exercises/last-sets?ids=a,b  -> { lastSets: Record<exerciseId, SetLog[]> }
export async function getLastSets(exerciseIds: string[], sessionId: string) {
  return withFallback(
    async () => (await api<{ lastSets: Record<string, SetLog[]> }>(`/api/exercises/last-sets?ids=${exerciseIds.map(encodeURIComponent).join(",")}`)).lastSets,
    () => lastSetsFrom(mergeHistory(demoHistory()), exerciseIds, sessionId),
  );
}

// GET /api/users/metrics  -> { heightCm, metrics: [{ recordedAt, weightKg }] }
export function getBodyMetrics() {
  return withFallback(() => api<MetricsResponse>("/api/users/metrics"), demoMetrics);
}

// POST /api/sessions/:id/complete  body { logs }  -> { session, adaptationNotes }
export function completeSession(id: string, logs: SetLog[]) {
  return withFallback<CompleteResponse>(
    () => api<CompleteResponse>(`/api/sessions/${encodeURIComponent(id)}/complete`, { method: "POST", body: JSON.stringify({ logs }) }),
    () => ({ session: { id, status: "COMPLETED" }, adaptationNotes: null }),
  );
}

// POST /api/sessions/:id/pivot  body { sessionExerciseId, reason }  (backend/src/routes/ai.routes.ts)
export function pivotExercise(sessionId: string, sessionExerciseId: string, current: Exercise, excludeIds: string[], reason: PivotReason) {
  return withFallback<PivotResult>(
    async () => normalizePivot(await api<RawPivot>(`/api/sessions/${encodeURIComponent(sessionId)}/pivot`, { method: "POST", body: JSON.stringify({ sessionExerciseId, reason }) })),
    () => demoPivot(current, excludeIds, reason),
  );
}

// pivotService.ts returns { action, to, matchScore, alternatives: Exercise[] }; the modal wants scored options.
type RawPivot = { action: "SWAP" | "TRIM"; to?: Exercise; matchScore?: number; trimmed?: number; alternatives?: (Exercise | { exercise: Exercise; score: number })[] };
function normalizePivot(r: RawPivot): PivotResult {
  const rest = (r.alternatives ?? []).map((a) => ("exercise" in a ? a : { exercise: a, score: 0 }));
  const alternatives = r.to && !rest.some((a) => a.exercise.id === r.to!.id) ? [{ exercise: r.to, score: r.matchScore ?? 0 }, ...rest] : rest;
  return { action: r.action, to: r.to, matchScore: r.matchScore, trimmed: r.trimmed, alternatives };
}
