// Gym-Floor Tracker & Analytics endpoints (docs/api-contracts.md §4).
// Mounted at /api. Paths are chosen so they never collide with GET /api/sessions/:id.
import { Router, type Response } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma.ts";
import { requireAuth, type AuthRequest } from "../middleware/auth.ts";

const router = Router();


const DAY = 86_400_000;
const mondayUtc = (d = new Date()) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - ((d.getUTCDay() + 6) % 7)));
const e1rm = (w: number, r: number) => (r <= 1 ? w : w * (1 + r / 30)); // Epley
const logFields = { exerciseId: true, setNumber: true, actualWeight: true, actualReps: true, actualRpe: true, notes: true, loggedAt: true } as const;

// POST /api/sessions/:id/complete  { logs: [{ exerciseId, setNumber, actualWeight, actualReps, actualRpe, notes? }] }
// -> { session: { id, status, completedAt, sessionRpe }, adaptationNotes }
const completeBody = z.object({
  logs: z.array(z.object({
    exerciseId: z.string().min(1).max(64),
    setNumber: z.number().int().min(1).max(20),
    actualWeight: z.number().min(0).max(1000),
    actualReps: z.number().int().min(0).max(100),
    actualRpe: z.number().min(1).max(10),
    notes: z.string().trim().max(200).optional().transform((v) => v || null),
  })).max(200),
});

router.post("/sessions/:id/complete", requireAuth, async (req: AuthRequest, res: Response): Promise<void> => {
  const body = completeBody.safeParse(req.body);
  if (!body.success) { res.status(400).json({ error: "Validation failed", details: body.error.issues }); return; }
  const userId = req.user!.id;
  const session = await prisma.workoutSession.findFirst({ where: { id: String(req.params.id), userId } });
  if (!session) { res.status(404).json({ error: "Session not found" }); return; }

  const { logs } = body.data;
  const ids = [...new Set(logs.map((l) => l.exerciseId))];
  const exercises = await prisma.exercise.findMany({ where: { id: { in: ids } }, select: { id: true, name: true } });
  if (exercises.length !== ids.length) { res.status(400).json({ error: "Unknown exerciseId in logs" }); return; }

  const sessionRpe = logs.length ? Math.round((logs.reduce((s, l) => s + l.actualRpe, 0) / logs.length) * 10) / 10 : null;
  const best: Record<string, number> = {};
  for (const l of logs) {
    const name = exercises.find((e) => e.id === l.exerciseId)!.name;
    best[name] = Math.max(best[name] ?? 0, Math.round(e1rm(l.actualWeight, l.actualReps) * 10) / 10);
  }

  const updated = await prisma.$transaction(async (tx) => {
    await tx.exerciseLog.deleteMany({ where: { sessionId: session.id } }); // re-sending a session replaces its sets
    if (logs.length) await tx.exerciseLog.createMany({ data: logs.map((l) => ({ ...l, sessionId: session.id })) });
    if (logs.length) await tx.userMetric.create({ data: { userId, estimatedOneRepMax: best, fatigueScore: sessionRpe } });
    return tx.workoutSession.update({
      where: { id: session.id },
      data: { status: "COMPLETED", completedAt: new Date(), sessionRpe },
      select: { id: true, status: true, completedAt: true, sessionRpe: true },
    });
  });
  // Coaching notes come from the AI adaptation engine (Track C); the UI shows its own until then.
  res.json({ session: updated, adaptationNotes: session.adaptationNotes ?? null });
});

// GET /api/history?weeks=8  -> { sessions: [{ id, title, scheduledDate, status, completedAt, logs }] }
// From the Monday `weeks - 1` weeks ago up to the end of this week, so upcoming sessions are included.
router.get("/history", requireAuth, async (req: AuthRequest, res: Response): Promise<void> => {
  const q = z.object({ weeks: z.coerce.number().int().min(1).max(52).default(8) }).safeParse(req.query);
  if (!q.success) { res.status(400).json({ error: "weeks must be 1-52" }); return; }
  const monday = mondayUtc();
  const sessions = await prisma.workoutSession.findMany({
    where: { userId: req.user!.id, scheduledDate: { gte: new Date(+monday - (q.data.weeks - 1) * 7 * DAY), lt: new Date(+monday + 7 * DAY) } },
    orderBy: { scheduledDate: "asc" },
    select: { id: true, title: true, scheduledDate: true, status: true, completedAt: true, exerciseLogs: { select: logFields, orderBy: { setNumber: "asc" } } },
  });
  res.json({ sessions: sessions.map(({ exerciseLogs, ...s }) => ({ ...s, logs: exerciseLogs })) });
});

// GET /api/exercises/last-sets?ids=a,b&exclude=sessionId
// -> { lastSets: { [exerciseId]: SetLog[] } }  sets from the latest completed session with that exercise
router.get("/exercises/last-sets", requireAuth, async (req: AuthRequest, res: Response): Promise<void> => {
  const q = z.object({ ids: z.string().max(2000), exclude: z.string().max(64).optional() }).safeParse(req.query);
  if (!q.success) { res.status(400).json({ error: "ids is required" }); return; }
  const ids = [...new Set(q.data.ids.split(",").map((s) => s.trim()).filter(Boolean))].slice(0, 30);
  const logs = await prisma.exerciseLog.findMany({
    where: {
      exerciseId: { in: ids },
      session: { userId: req.user!.id, status: "COMPLETED", ...(q.data.exclude ? { id: { not: q.data.exclude } } : {}) },
    },
    orderBy: [{ loggedAt: "desc" }, { setNumber: "asc" }],
    select: { ...logFields, sessionId: true },
    take: 600,
  });
  const lastSets: Record<string, unknown[]> = {};
  for (const id of ids) {
    const mine = logs.filter((l) => l.exerciseId === id);
    if (!mine.length) continue;
    const latest = mine[0]!.sessionId;
    lastSets[id] = mine.filter((l) => l.sessionId === latest).sort((a, b) => a.setNumber - b.setNumber).map(({ sessionId: _s, ...l }) => l);
  }
  res.json({ lastSets });
});

// GET /api/users/metrics  -> { heightCm, metrics: [{ recordedAt, weightKg }] }
router.get("/users/metrics", requireAuth, async (req: AuthRequest, res: Response): Promise<void> => {
  const user = await prisma.user.findUnique({ where: { id: req.user!.id }, select: { heightCm: true, weightKg: true, createdAt: true } });
  if (!user) { res.status(404).json({ error: "User not found" }); return; }
  const rows = await prisma.userMetric.findMany({
    where: { userId: req.user!.id, weightKg: { not: null } },
    orderBy: { recordedAt: "asc" },
    select: { recordedAt: true, weightKg: true },
  });
  // The onboarding weight is the first point until the user logs more.
  const metrics = rows.length || user.weightKg == null ? rows : [{ recordedAt: user.createdAt, weightKg: user.weightKg }];
  res.json({ heightCm: user.heightCm, metrics });
});

// ---------- Quick Pivot (FR5 "one-click gym emergency swap") ----------
// POST /api/sessions/:id/pivot        { sessionExerciseId, reason }
//   -> SWAP: { action, to, matchScore, alternatives: [{ exercise, score }] }   (nothing is saved yet)
//   -> TRIM: { action: "TRIM", trimmed }                                       (short on time: the client trims the rest)
// POST /api/sessions/:id/pivot/apply  { sessionExerciseId, exerciseId }
//   -> { plannedExercise }   saves the swap, so the session keeps it after a reload
const REASONS = ["EQUIPMENT_TAKEN", "JOINT_DISCOMFORT", "SHORT_ON_TIME"] as const;
const exerciseFields = {
  id: true, name: true, primaryMuscle: true, secondaryMuscles: true, movementPattern: true, equipment: true,
  difficultyTier: true, contraindications: true, instructions: true, videoUrl: true, featureVector: true,
} as const;
type Ex = { id: string; primaryMuscle: string; secondaryMuscles: string[]; movementPattern: string; difficultyTier: number; featureVector: number[] };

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
const score = (a: Ex, b: Ex) => {
  const s = cosine(...structural(a, b));
  const f = a.featureVector.length && a.featureVector.length === b.featureVector.length ? cosine(a.featureVector, b.featureVector) : s;
  return Math.round(((s + f) / 2) * 100) / 100;
};

async function ownedOpenSession(userId: string, sessionId: string) {
  return prisma.workoutSession.findFirst({
    where: { id: sessionId, userId },
    select: { id: true, status: true, plannedExercises: { select: { id: true, exerciseId: true } } },
  });
}

router.post("/sessions/:id/pivot", requireAuth, async (req: AuthRequest, res: Response): Promise<void> => {
  const body = z.object({ sessionExerciseId: z.string().min(1).max(64), reason: z.enum(REASONS) }).safeParse(req.body);
  if (!body.success) { res.status(400).json({ error: "Validation failed", details: body.error.issues }); return; }
  const userId = req.user!.id;
  const session = await ownedOpenSession(userId, String(req.params.id));
  if (!session) { res.status(404).json({ error: "Session not found" }); return; }
  if (session.status === "COMPLETED") { res.status(409).json({ error: "Session is already completed", code: "SESSION_COMPLETED" }); return; }
  const planned = session.plannedExercises.find((p) => p.id === body.data.sessionExerciseId);
  if (!planned) { res.status(404).json({ error: "Exercise is not part of this session" }); return; }

  if (body.data.reason === "SHORT_ON_TIME") {
    res.json({ action: "TRIM", trimmed: session.plannedExercises.length });
    return;
  }

  const [user, current, all] = await Promise.all([
    prisma.user.findUnique({ where: { id: userId }, select: { availableEquipment: true, injuryContraindications: true } }),
    prisma.exercise.findUnique({ where: { id: planned.exerciseId }, select: exerciseFields }),
    prisma.exercise.findMany({ select: exerciseFields }),
  ]);
  if (!current) { res.status(404).json({ error: "Exercise not found" }); return; }
  const have = new Set(["BODYWEIGHT", ...(user?.availableEquipment ?? [])]);
  const anyGear = !user?.availableEquipment?.length;
  const avoid = new Set(user?.injuryContraindications ?? []);
  const inSession = new Set(session.plannedExercises.map((p) => p.exerciseId));

  const candidates = all.filter((e) =>
    !inSession.has(e.id) &&
    e.primaryMuscle === current.primaryMuscle &&
    (anyGear || have.has(e.equipment)) &&
    !e.contraindications.some((c) => avoid.has(c)) &&
    (body.data.reason === "EQUIPMENT_TAKEN"
      ? e.equipment !== current.equipment
      : !e.contraindications.some((c) => current.contraindications.includes(c))));

  const ranked = candidates
    .map((e) => ({ exercise: e, score: score(current, e) }))
    .sort((a, b) => b.score - a.score || a.exercise.difficultyTier - b.exercise.difficultyTier)
    .slice(0, 3)
    .map(({ exercise: { featureVector: _v, ...exercise }, score }) => ({ exercise, score }));
  if (!ranked.length) { res.status(404).json({ error: "No safe alternative found", code: "NO_MATCH" }); return; }
  res.json({ action: "SWAP", to: ranked[0]!.exercise, matchScore: ranked[0]!.score, alternatives: ranked });
});

router.post("/sessions/:id/pivot/apply", requireAuth, async (req: AuthRequest, res: Response): Promise<void> => {
  const body = z.object({ sessionExerciseId: z.string().min(1).max(64), exerciseId: z.string().min(1).max(64) }).safeParse(req.body);
  if (!body.success) { res.status(400).json({ error: "Validation failed", details: body.error.issues }); return; }
  const session = await ownedOpenSession(req.user!.id, String(req.params.id));
  if (!session) { res.status(404).json({ error: "Session not found" }); return; }
  if (session.status === "COMPLETED") { res.status(409).json({ error: "Session is already completed", code: "SESSION_COMPLETED" }); return; }
  if (!session.plannedExercises.some((p) => p.id === body.data.sessionExerciseId)) { res.status(404).json({ error: "Exercise is not part of this session" }); return; }
  const target = await prisma.exercise.findUnique({ where: { id: body.data.exerciseId }, select: { id: true } });
  if (!target) { res.status(400).json({ error: "Unknown exerciseId" }); return; }
  const plannedExercise = await prisma.plannedExercise.update({
    where: { id: body.data.sessionExerciseId },
    data: { exerciseId: target.id, targetWeight: null },
    select: { id: true, exerciseId: true, orderIndex: true, targetSets: true, targetReps: true, targetRpe: true, restSeconds: true },
  });
  res.json({ plannedExercise });
});

export default router;
