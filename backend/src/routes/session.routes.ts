import { Router, type Response } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma.ts";
import { requireAuth, type AuthRequest } from "../middleware/auth.ts";

const router = Router();
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

router.get("/calendar", requireAuth, async (req: AuthRequest, res: Response): Promise<void> => {
  const q = z.object({ start: day, end: day }).safeParse(req.query);
  if (!q.success) { res.status(400).json({ error: "start and end must be YYYY-MM-DD" }); return; }
  const sessions = await prisma.workoutSession.findMany({
    where: { userId: req.user!.id, scheduledDate: { gte: new Date(`${q.data.start}T00:00:00.000Z`), lte: new Date(`${q.data.end}T23:59:59.999Z`) } },
    orderBy: { scheduledDate: "asc" },
    select: { id: true, title: true, scheduledDate: true, status: true },
  });
  res.json({ sessions });
});

router.patch("/:id/reschedule", requireAuth, async (req: AuthRequest, res: Response): Promise<void> => {
  const body = z.object({ scheduledDate: z.string().datetime() }).safeParse(req.body);
  if (!body.success) { res.status(400).json({ error: "Validation failed" }); return; }
  const found = await prisma.workoutSession.findFirst({ where: { id: String(req.params.id), userId: req.user!.id } });
  if (!found) { res.status(404).json({ error: "Session not found" }); return; }
  const session = await prisma.workoutSession.update({ where: { id: found.id }, data: { scheduledDate: new Date(body.data.scheduledDate) } });
  res.json({ session });
});

router.get("/:id", requireAuth, async (req: AuthRequest, res: Response): Promise<void> => {
  const session = await prisma.workoutSession.findFirst({
    where: { id: String(req.params.id), userId: req.user!.id },
    include: { plannedExercises: { orderBy: { orderIndex: "asc" }, include: { exercise: { select: { name: true, primaryMuscle: true, equipment: true, instructions: true } } } } },
  });
  if (!session) { res.status(404).json({ error: "Session not found" }); return; }
  res.json({ session });
});

export default router;
