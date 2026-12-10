import { Router } from "express";
import type { Response } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma.ts";
import { requireAuth } from "../middleware/auth.ts";
import type { AuthRequest } from "../middleware/auth.ts";

const router = Router();

const onboardingSchema = z.object({
  age: z.number().int().min(13).max(100),
  weightKg: z.number().min(30).max(300),
  heightCm: z.number().min(100).max(250),
  experienceLevel: z.enum(["BEGINNER", "INTERMEDIATE", "ADVANCED"]),
  goal: z.enum(["HYPERTROPHY", "STRENGTH", "ENDURANCE", "WEIGHT_LOSS", "GENERAL_FITNESS"]),
  availableEquipment: z.array(z.string()).default([]),
  injuryContraindications: z.array(z.string()).default([]),
  daysPerWeek: z.number().int().min(1).max(7),
});

// GET /api/users/me
router.get("/me", requireAuth, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user!.id },
      select: {
        id: true,
        email: true,
        fullName: true,
        age: true,
        weightKg: true,
        heightCm: true,
        experienceLevel: true,
        goal: true,
        availableEquipment: true,
        injuryContraindications: true,
        daysPerWeek: true,
        createdAt: true,
      },
    });

    if (!user) {
      res.status(404).json({ error: "User not found" });
      return;
    }

    const activePlan = await prisma.workoutPlan.findFirst({
      where: { userId: req.user!.id, isActive: true },
      orderBy: { createdAt: "desc" },
    });

    res.status(200).json({ user, activePlan });
  } catch (err) {
    console.error("Get profile error:", err);
    res.status(500).json({ error: "Failed to fetch user profile" });
  }
});

// PUT /api/users/onboarding
router.put("/onboarding", requireAuth, async (req: AuthRequest, res: Response): Promise<void> => {
  const parsed = onboardingSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Validation failed", details: parsed.error.flatten() });
    return;
  }

  try {
    const updatedUser = await prisma.user.update({
      where: { id: req.user!.id },
      data: parsed.data,
      select: {
        id: true,
        email: true,
        fullName: true,
        age: true,
        weightKg: true,
        heightCm: true,
        experienceLevel: true,
        goal: true,
        availableEquipment: true,
        injuryContraindications: true,
        daysPerWeek: true,
      },
    });

    res.status(200).json({ message: "Onboarding profile saved", user: updatedUser });
  } catch (err) {
    console.error("Onboarding update error:", err);
    res.status(500).json({ error: "Failed to update onboarding profile" });
  }
});

export default router;
