// Data access for the Gym-Floor Tracker, Library and Analytics screens.
// Every call tries the real endpoint first (see docs/api-contracts.md §4). If the backend
// is not running, or NEXT_PUBLIC_DEMO=1, it falls back to demo data and reports
// source: "demo", so the UI can show a small "demo data" badge.
import { api, ApiError } from "@/lib/apiClient";
import { CATALOG, registerExercises } from "./catalog";
import { demoHistory, demoMetrics, demoPivot, demoSession, lastSetsFrom } from "./demo";
import { mergeHistory } from "./store";
import type {
  CompleteResponse, Difficulty, Equipment, Exercise, HistorySession, MetricsResponse, Muscle, PivotReason, PivotResult,
  PlannedExercise, SetLog, Source, WorkoutSessionDetail,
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

// ---------- normalising backend rows ----------
// The seeded Exercise table (backend/prisma/seed.ts) has no Turkish names and often no
// instructions, and GET /api/sessions/:id only sends { name, primaryMuscle, equipment, instructions }
// for each exercise. Missing fields are filled from the local catalog, matched by name.
const BY_NAME = new Map(CATALOG.map((e) => [e.name.toLowerCase(), e]));
const ALIAS: Record<string, string> = { "barbell overhead press": "overhead press", "cable face pull": "face pull" };
const NAME_TR: Record<string, string> = {
  "Ab Wheel Rollout": "Ab Wheel Rollout", "Bodyweight Calf Raise": "Vücut Ağırlığıyla Baldır Kaldırma", "Bulgarian Split Squat": "Bulgar Split Squat",
  "Cable Pull-Through": "Kablo Pull-Through", "Chin-Up": "Chin-Up (Ters Tutuş Barfiks)", "Close-Grip Push-Up": "Dar Tutuş Şınav",
  "Dumbbell Calf Raise": "Dumbbell ile Baldır Kaldırma", "Dumbbell Step-Up": "Dumbbell Step-Up", "Hanging Knee Raise": "Asılı Diz Çekme",
  "Inverted Row": "Ters Row", "Lying Leg Curl": "Yüzüstü Leg Curl", "Machine Row": "Makinede Row", "Machine Shoulder Press": "Makinede Omuz Press",
  "Nordic Curl": "Nordic Curl", "Russian Twist": "Russian Twist",
};

type RawExercise = { id?: string; name: string; nameTr?: string; primaryMuscle?: string; secondaryMuscles?: string[]; movementPattern?: string; equipment?: string;
  difficultyTier?: number; contraindications?: string[]; stressedJoints?: string[]; instructions?: string | null; instructionsTr?: string; videoUrl?: string | null };

export function normalizeExercise(r: RawExercise, id?: string): Exercise {
  const key = r.name.toLowerCase();
  const c = BY_NAME.get(ALIAS[key] ?? key);
  return {
    id: id ?? r.id ?? c?.id ?? key,
    name: r.name,
    nameTr: r.nameTr ?? c?.nameTr ?? NAME_TR[r.name],
    primaryMuscle: (r.primaryMuscle ?? c?.primaryMuscle ?? "CORE") as Muscle,
    secondaryMuscles: (r.secondaryMuscles ?? c?.secondaryMuscles ?? []) as Muscle[],
    movementPattern: r.movementPattern ?? c?.movementPattern ?? "",
    equipment: (r.equipment ?? c?.equipment ?? "BODYWEIGHT") as Equipment,
    difficultyTier: (r.difficultyTier ?? c?.difficultyTier ?? 1) as Difficulty,
    instructions: r.instructions || c?.instructions || "",
    instructionsTr: r.instructionsTr ?? (r.instructions ? undefined : c?.instructionsTr),
    videoUrl: r.videoUrl ?? c?.videoUrl ?? null,
    stressedJoints: r.stressedJoints ?? r.contraindications?.map((j) => j.toLowerCase()) ?? c?.stressedJoints ?? [],
  };
}

// The library is small (≈55 rows) and does not change during a visit: fetch it once.
let library: Promise<Exercise[]> | null = null;
function fetchLibrary() {
  library ??= api<{ exercises: RawExercise[] }>("/api/exercises")
    .then((r) => { const list = r.exercises.map((e) => normalizeExercise(e)); registerExercises(list); return list; })
    .catch((e) => { library = null; throw e; });
  return library;
}

// GET /api/exercises?q=&muscle=&equipment=&tier=  -> { exercises: Exercise[] }
export function getExercises() {
  return withFallback(fetchLibrary, () => CATALOG);
}

type RawPlanned = Omit<PlannedExercise, "exercise"> & { exercise: RawExercise };
type RawSession = Omit<WorkoutSessionDetail, "plannedExercises"> & { plannedExercises: RawPlanned[] };

// GET /api/sessions/:id  -> { session }  (plannedExercises[].exercise holds only a few fields)
export function getSession(id: string) {
  return withFallback(
    async () => {
      const { session } = await api<{ session: RawSession }>(`/api/sessions/${encodeURIComponent(id)}`);
      const lib = await fetchLibrary().catch(() => [] as Exercise[]);
      const byId = new Map(lib.map((e) => [e.id, e]));
      const plannedExercises = [...session.plannedExercises]
        .sort((a, b) => a.orderIndex - b.orderIndex)
        .map((p) => ({ ...p, exercise: normalizeExercise({ ...byId.get(p.exerciseId), ...p.exercise }, p.exerciseId) }));
      registerExercises(plannedExercises.map((p) => p.exercise));
      return { ...session, plannedExercises } as WorkoutSessionDetail;
    },
    () => demoSession(id),
  );
}

// GET /api/history?weeks=8  -> { sessions: HistorySession[] }  (this week's planned sessions included)
export async function getHistory(weeks = 8) {
  const r = await withFallback(
    async () => (await api<{ sessions: HistorySession[] }>(`/api/history?weeks=${weeks}`)).sessions,
    demoHistory,
  );
  return { ...r, data: r.source === "demo" ? mergeHistory(r.data) : r.data };
}

// GET /api/exercises/last-sets?ids=a,b&exclude=sessionId  -> { lastSets: Record<exerciseId, SetLog[]> }
export async function getLastSets(exerciseIds: string[], sessionId: string) {
  return withFallback(
    async () => (await api<{ lastSets: Record<string, SetLog[]> }>(
      `/api/exercises/last-sets?ids=${exerciseIds.map(encodeURIComponent).join(",")}&exclude=${encodeURIComponent(sessionId)}`,
    )).lastSets,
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
    () => api<CompleteResponse>(`/api/sessions/${encodeURIComponent(id)}/complete`, {
      method: "POST",
      body: JSON.stringify({ logs: logs.map(({ exerciseId, setNumber, actualWeight, actualReps, actualRpe, notes }) => ({ exerciseId, setNumber, actualWeight, actualReps, actualRpe, ...(notes?.trim() ? { notes: notes.trim().slice(0, 200) } : {}) })) }),
    }),
    () => ({ session: { id, status: "COMPLETED" }, adaptationNotes: null }),
  );
}

// POST /api/sessions/:id/pivot  body { sessionExerciseId, reason }  (backend/src/routes/ai.routes.ts).
// Until that route is mounted, the same ranking runs here on the real library (or the demo catalog).
export async function pivotExercise(sessionId: string, sessionExerciseId: string, current: Exercise, excludeIds: string[], reason: PivotReason): Promise<{ data: PivotResult; source: Source }> {
  if (!DEMO) {
    try {
      const raw = await api<RawPivot>(`/api/sessions/${encodeURIComponent(sessionId)}/pivot`, { method: "POST", body: JSON.stringify({ sessionExerciseId, reason }) });
      return { data: normalizePivot(raw), source: "api" };
    } catch (e) {
      // the backend looked and found nothing safe: say so rather than guess in the browser
      if (e instanceof ApiError && e.status === 404 && e.code === "NO_MATCH") return { data: { action: "SWAP", alternatives: [] }, source: "api" };
      /* otherwise fall through to the local ranking */
    }
  }
  const fromCatalog = CATALOG.some((e) => e.id === current.id);
  const pool = fromCatalog ? CATALOG : await fetchLibrary().catch(() => CATALOG);
  return { data: demoPivot(current, excludeIds, reason, pool), source: "demo" };
}

// POST /api/sessions/:id/pivot/apply  { sessionExerciseId, exerciseId }: saves a picked swap,
// so the session still shows it after a reload. Demo mode has nothing to save to.
export async function applySwap(sessionId: string, sessionExerciseId: string, exerciseId: string): Promise<boolean> {
  if (DEMO) return false;
  try {
    await api(`/api/sessions/${encodeURIComponent(sessionId)}/pivot/apply`, { method: "POST", body: JSON.stringify({ sessionExerciseId, exerciseId }) });
    return true;
  } catch { return false; }
}

// pivotService.ts returns { action, to, matchScore, alternatives: Exercise[] }; the modal wants scored options.
type RawPivot = { action: "SWAP" | "TRIM"; to?: RawExercise; matchScore?: number; trimmed?: number; alternatives?: (RawExercise | { exercise: RawExercise; score: number })[] };
function normalizePivot(r: RawPivot): PivotResult {
  const rest = (r.alternatives ?? []).map((a) => ("exercise" in a ? { exercise: normalizeExercise(a.exercise), score: a.score } : { exercise: normalizeExercise(a), score: 0 }));
  const to = r.to ? normalizeExercise(r.to) : undefined;
  const alternatives = to && !rest.some((a) => a.exercise.id === to.id) ? [{ exercise: to, score: r.matchScore ?? 0 }, ...rest] : rest;
  return { action: r.action, to, matchScore: r.matchScore, trimmed: r.trimmed, alternatives };
}
