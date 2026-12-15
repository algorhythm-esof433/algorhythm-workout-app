import type { Response, NextFunction } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma.ts";
import type { AuthRequest } from "./auth.ts";

const uuidSchema = z.string().uuid("Invalid resource ID format");

export const requirePlanOwnership = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  const userId = req.user?.id;
  if (!userId) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }

  const parsedPlanId = uuidSchema.safeParse(req.params.planId ?? req.params.id);
  if (!parsedPlanId.success) {
    res.status(400).json({ error: "Invalid workout plan ID" });
    return;
  }

  try {
    const plan = await prisma.workoutPlan.findUnique({
      where: { id: parsedPlanId.data },
      select: { userId: true },
    });

    if (!plan) {
      res.status(404).json({ error: "Workout plan not found" });
      return;
    }

    if (plan.userId !== userId) {
      res.status(403).json({ error: "Forbidden: You do not own this workout plan" });
      return;
    }

    next();
  } catch (err) {
    console.error("Plan ownership check error:", err);
    res.status(500).json({ error: "Internal server error verifying resource ownership" });
  }
};

export const requireSessionOwnership = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  const userId = req.user?.id;
  if (!userId) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }

  const parsedSessionId = uuidSchema.safeParse(req.params.sessionId ?? req.params.id);
  if (!parsedSessionId.success) {
    res.status(400).json({ error: "Invalid workout session ID" });
    return;
  }

  try {
    const session = await prisma.workoutSession.findUnique({
      where: { id: parsedSessionId.data },
      select: { userId: true },
    });

    if (!session) {
      res.status(404).json({ error: "Workout session not found" });
      return;
    }

    if (session.userId !== userId) {
      res.status(403).json({ error: "Forbidden: You do not own this workout session" });
      return;
    }

    next();
  } catch (err) {
    console.error("Session ownership check error:", err);
    res.status(500).json({ error: "Internal server error verifying resource ownership" });
  }
};
