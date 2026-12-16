import { Router, type Response } from "express";
import { prisma } from "../lib/prisma.ts";
import { requireAuth, type AuthRequest } from "../middleware/auth.ts";
import { buildPlan } from "../services/aiPlanService.ts";

const router = Router();

router.post("/generate", requireAuth, async (req: AuthRequest, res: Response): Promise<void> => {
  const userId = req.user!.id;
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) { res.status(404).json({ error: "User not found" }); return; }
  const all = await prisma.exercise.findMany();
  if (all.length < 10) { res.status(409).json({ error: "Exercise library is empty. Run `npm run seed` first." }); return; }
  try {
    const { days, sessions, rationale, log, usedLlm } = await buildPlan(user, all);
    const plan = await prisma.$transaction(async (tx) => {
      await tx.workoutPlan.updateMany({ where: { userId, isActive: true }, data: { isActive: false } });
      return tx.workoutPlan.create({
        data: {
          userId, title: `${days}-day ${user.goal.toLowerCase().replace("_", " ")} plan`, goal: user.goal, weeksCount: 4, aiRationale: rationale,
          sessions: { create: sessions.map((s) => ({
            userId, title: s.title, scheduledDate: s.date,
            plannedExercises: { create: s.items.map((it, i) => ({
              exerciseId: it.exerciseId, orderIndex: i, targetSets: it.sets, targetReps: it.reps, targetRpe: it.rpe, restSeconds: it.rest,
            })) },
          })) },
        },
        include: { _count: { select: { sessions: true } } },
      });
    });
    res.status(201).json({ planId: plan.id, sessions: plan._count.sessions, rationale, guardrailLog: log, usedLlm });
  } catch (err) {
    res.status(422).json({ error: err instanceof Error ? err.message : "Could not generate a plan" });
  }
});

export default router;
