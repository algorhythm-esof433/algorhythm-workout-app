import { Router } from "express";
import type { Response } from "express";
import bcrypt from "bcrypt";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import { prisma } from "../lib/prisma.ts";
import { requireAuth } from "../middleware/auth.ts";
import type { AuthRequest } from "../middleware/auth.ts";

const router = Router();

// Same limits as frontend/src/lib/validation.ts. Each message is an error code the
// onboarding screen translates and shows under the matching field.
const num = (required: string, invalid = required) => z.number({ error: (i) => (i.input === undefined ? required : invalid) });
const onboardingSchema = z.object({
  age: num("AGE_REQUIRED", "AGE_INT").int("AGE_INT").min(13, "AGE_RANGE").max(100, "AGE_RANGE"),
  weightKg: num("WEIGHT_REQUIRED", "WEIGHT_RANGE").min(30, "WEIGHT_RANGE").max(300, "WEIGHT_RANGE"),
  heightCm: num("HEIGHT_REQUIRED", "HEIGHT_RANGE").min(100, "HEIGHT_RANGE").max(250, "HEIGHT_RANGE"),
  experienceLevel: z.enum(["BEGINNER", "INTERMEDIATE", "ADVANCED"], { error: "LEVEL_REQUIRED" }),
  goal: z.enum(["HYPERTROPHY", "STRENGTH", "ENDURANCE", "WEIGHT_LOSS", "GENERAL_FITNESS"], { error: "GOAL_REQUIRED" }),
  availableEquipment: z
    .array(z.enum(["BODYWEIGHT", "DUMBBELL", "BARBELL", "CABLE", "MACHINE"], { error: "EQUIPMENT_INVALID" }), { error: "EQUIPMENT_REQUIRED" })
    .min(1, "EQUIPMENT_REQUIRED")
    .transform((a) => [...new Set(a)]),
  // the same codes as the exercises' contraindications in the seed
  injuryContraindications: z
    .array(z.enum(["SHOULDER", "KNEE", "LOWER_BACK", "WRIST", "ELBOW"], { error: "INJURY_INVALID" }))
    .default([])
    .transform((a) => [...new Set(a)]),
  // the plan generator builds 2 to 6 days a week
  daysPerWeek: z.number({ error: "DAYS_RANGE" }).int("DAYS_RANGE").min(2, "DAYS_RANGE").max(6, "DAYS_RANGE"),
  // not stored; the client must show the health note and get a yes
  disclaimerAccepted: z.literal(true, { error: "DISCLAIMER_REQUIRED" }),
});

// PATCH /api/users/me: any of the onboarding fields, plus the name. Only the fields sent change.
const profileSchema = onboardingSchema
  .omit({ disclaimerAccepted: true, injuryContraindications: true })
  .partial()
  .extend({
    // same rules as sign-up (auth.routes.ts)
    fullName: z.string({ error: "NAME_REQUIRED" }).trim().min(1, "NAME_REQUIRED").min(2, "NAME_TOO_SHORT").max(60, "NAME_TOO_LONG")
      .regex(/^\p{L}[\p{L}\p{M}' .-]*$/u, "NAME_INVALID").optional(),
    // no default here, so leaving it out keeps the saved areas
    injuryContraindications: z
      .array(z.enum(["SHOULDER", "KNEE", "LOWER_BACK", "WRIST", "ELBOW"], { error: "INJURY_INVALID" }))
      .transform((a) => [...new Set(a)])
      .optional(),
  });

// PUT /api/users/me/password
const passwordSchema = z.object({
  currentPassword: z.string({ error: "CURRENT_PASSWORD_REQUIRED" }).min(1, "CURRENT_PASSWORD_REQUIRED").max(200, "CURRENT_PASSWORD_WRONG"),
  newPassword: z
    .string({ error: "PASSWORD_REQUIRED" })
    .min(1, "PASSWORD_REQUIRED")
    .min(8, "PASSWORD_TOO_SHORT")
    .refine((v) => Buffer.byteLength(v, "utf8") <= 72, "PASSWORD_TOO_LONG")
    .refine((v) => /\p{L}/u.test(v) && /\d/.test(v), "PASSWORD_WEAK")
    .refine((v) => v.trim() === v, "PASSWORD_SPACES"),
});
// guessing the current password with a stolen token: 10 tries a quarter hour per IP
const passwordLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: "draft-8", legacyHeaders: false,
  message: { error: "Too many attempts. Try again later.", code: "RATE_LIMITED" },
});

const profileSelect = {
  id: true, email: true, fullName: true, age: true, weightKg: true, heightCm: true, experienceLevel: true, goal: true,
  availableEquipment: true, injuryContraindications: true, daysPerWeek: true, createdAt: true,
} as const;

function fieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) out[String(issue.path[0] ?? "form")] ??= issue.message;
  return out;
}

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
    res.status(400).json({ error: "Validation failed", code: "VALIDATION", fields: fieldErrors(parsed.error) });
    return;
  }
  const { disclaimerAccepted: _accepted, ...profile } = parsed.data;

  try {
    const updatedUser = await prisma.user.update({
      where: { id: req.user!.id },
      data: profile,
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

// PATCH /api/users/me -> { user }
router.patch("/me", requireAuth, async (req: AuthRequest, res: Response): Promise<void> => {
  const parsed = profileSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({ error: "Validation failed", code: "VALIDATION", fields: fieldErrors(parsed.error) });
    return;
  }
  const data = Object.fromEntries(Object.entries(parsed.data).filter(([, v]) => v !== undefined));
  try {
    const user = await prisma.user.update({ where: { id: req.user!.id }, data, select: profileSelect });
    res.status(200).json({ user });
  } catch (err) {
    console.error("Profile update error:", err);
    res.status(500).json({ error: "Failed to update profile" });
  }
});

// PUT /api/users/me/password -> { ok: true }
router.put("/me/password", requireAuth, passwordLimiter, async (req: AuthRequest, res: Response): Promise<void> => {
  const parsed = passwordSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({ error: "Validation failed", code: "VALIDATION", fields: fieldErrors(parsed.error) });
    return;
  }
  const { currentPassword, newPassword } = parsed.data;
  try {
    const found = await prisma.user.findUnique({ where: { id: req.user!.id }, select: { email: true, passwordHash: true } });
    if (!found) { res.status(404).json({ error: "User not found" }); return; }
    if (!(await bcrypt.compare(currentPassword, found.passwordHash))) {
      res.status(400).json({ error: "Validation failed", code: "VALIDATION", fields: { currentPassword: "CURRENT_PASSWORD_WRONG" } });
      return;
    }
    const issue = newPassword === currentPassword ? "PASSWORD_SAME" : newPassword.toLowerCase() === found.email ? "PASSWORD_IS_EMAIL" : null;
    if (issue) {
      res.status(400).json({ error: "Validation failed", code: "VALIDATION", fields: { newPassword: issue } });
      return;
    }
    await prisma.user.update({ where: { id: req.user!.id }, data: { passwordHash: await bcrypt.hash(newPassword, 12) } });
    res.status(200).json({ ok: true });
  } catch (err) {
    console.error("Password change error:", err);
    res.status(500).json({ error: "Failed to change password" });
  }
});

export default router;
