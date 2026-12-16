import { Router, type Response } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma.ts";
import { requireAuth, type AuthRequest } from "../middleware/auth.ts";

const router = Router();

router.get("/", requireAuth, async (req: AuthRequest, res: Response): Promise<void> => {
  const q = z.object({
    q: z.string().max(60).optional(), muscle: z.string().max(30).optional(),
    equipment: z.string().max(30).optional(), tier: z.coerce.number().int().min(1).max(3).optional(),
  }).safeParse(req.query);
  if (!q.success) { res.status(400).json({ error: "Invalid filters" }); return; }
  const { q: text, muscle, equipment, tier } = q.data;
  const exercises = await prisma.exercise.findMany({
    where: {
      ...(text ? { name: { contains: text, mode: "insensitive" as const } } : {}),
      ...(muscle ? { primaryMuscle: muscle.toUpperCase() } : {}),
      ...(equipment ? { equipment: equipment.toUpperCase() } : {}),
      ...(tier ? { difficultyTier: tier } : {}),
    },
    orderBy: { name: "asc" },
    select: { id: true, name: true, primaryMuscle: true, secondaryMuscles: true, movementPattern: true, equipment: true, difficultyTier: true, contraindications: true, instructions: true, videoUrl: true },
  });
  res.json({ exercises });
});

export default router;
