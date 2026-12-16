import { Router } from "express";
import type { Request, Response } from "express";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import { z } from "zod";
import { rateLimit } from "express-rate-limit";
import { prisma } from "../lib/prisma.ts";

const router = Router();

const authLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 10,
  message: { error: "Too many authentication attempts. Please try again in 1 minute.", code: "RATE_LIMITED" },
  standardHeaders: true,
  legacyHeaders: false,
});

// Validation rules. The frontend checks the same rules (frontend/src/lib/validation.ts) and shows
// the error under the field; every issue message here is a code the UI translates (TR/EN).
const emailField = z
  .string({ error: "EMAIL_REQUIRED" })
  .trim()
  .toLowerCase()
  .min(1, "EMAIL_REQUIRED")
  .max(254, "EMAIL_TOO_LONG")
  .email("EMAIL_INVALID");

const registerSchema = z.object({
  fullName: z
    .string({ error: "NAME_REQUIRED" })
    .trim()
    .min(1, "NAME_REQUIRED")
    .min(2, "NAME_TOO_SHORT")
    .max(60, "NAME_TOO_LONG")
    // letters (any language), spaces, apostrophe, dot and hyphen; must start with a letter
    .regex(/^\p{L}[\p{L}\p{M}' .-]*$/u, "NAME_INVALID"),
  email: emailField,
  password: z
    .string({ error: "PASSWORD_REQUIRED" })
    .min(1, "PASSWORD_REQUIRED")
    .min(8, "PASSWORD_TOO_SHORT")
    // bcrypt only reads the first 72 bytes (Turkish letters take 2 bytes each)
    .refine((v) => Buffer.byteLength(v, "utf8") <= 72, "PASSWORD_TOO_LONG")
    .refine((v) => /\p{L}/u.test(v) && /\d/.test(v), "PASSWORD_WEAK")
    .refine((v) => v.trim() === v, "PASSWORD_SPACES"),
}).refine((d) => d.password.toLowerCase() !== d.email, { path: ["password"], message: "PASSWORD_IS_EMAIL" });

const loginSchema = z.object({
  email: emailField,
  password: z.string({ error: "PASSWORD_REQUIRED" }).min(1, "PASSWORD_REQUIRED").max(200, "PASSWORD_TOO_LONG"),
});

/** First error code per field, e.g. { email: "EMAIL_INVALID", password: "PASSWORD_WEAK" }. */
function fieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "form");
    out[key] ??= issue.message;
  }
  return out;
}

// Compared against when the e-mail is unknown, so a wrong e-mail and a wrong password take the same time.
const DUMMY_HASH = bcrypt.hashSync("timing-equaliser-not-a-real-password", 12);

interface RefreshPayload {
  userId: string;
  email: string;
}

function issueTokens(user: { id: string; email: string }, res: Response): string {
  const accessSecret = process.env.JWT_SECRET!;
  const refreshSecret = process.env.JWT_REFRESH_SECRET!;

  const accessToken = jwt.sign(
    { userId: user.id, email: user.email },
    accessSecret,
    { algorithm: "HS256", expiresIn: "30m" }
  );

  const refreshToken = jwt.sign(
    { userId: user.id, email: user.email },
    refreshSecret,
    { algorithm: "HS256", expiresIn: "7d" }
  );

  res.cookie("refreshToken", refreshToken, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });

  return accessToken;
}

// POST /api/auth/register
router.post("/register", authLimiter, async (req: Request, res: Response): Promise<void> => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Validation failed", code: "VALIDATION", fields: fieldErrors(parsed.error) });
    return;
  }

  const { email, password, fullName } = parsed.data;

  try {
    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      res.status(409).json({ error: "An account with this email already exists", code: "EMAIL_TAKEN", fields: { email: "EMAIL_TAKEN" } });
      return;
    }

    const passwordHash = await bcrypt.hash(password, 12);

    const user = await prisma.user.create({
      data: { email, passwordHash, fullName },
      select: { id: true, email: true, fullName: true, createdAt: true },
    });

    const accessToken = issueTokens(user, res);
    res.status(201).json({ accessToken, user });
  } catch (err) {
    console.error("Register error:", err);
    res.status(500).json({ error: "Internal server error during registration" });
  }
});

// POST /api/auth/login
router.post("/login", authLimiter, async (req: Request, res: Response): Promise<void> => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid email or password format", code: "VALIDATION", fields: fieldErrors(parsed.error) });
    return;
  }

  const { email, password } = parsed.data;

  try {
    const user = await prisma.user.findUnique({ where: { email } });
    // always run one bcrypt compare, so response time does not reveal whether the e-mail exists
    const validPassword = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);
    if (!user || !validPassword) {
      res.status(401).json({ error: "Invalid email or password", code: "INVALID_CREDENTIALS" });
      return;
    }

    const accessToken = issueTokens({ id: user.id, email: user.email }, res);
    res.status(200).json({
      accessToken,
      user: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        experienceLevel: user.experienceLevel,
        goal: user.goal,
      },
    });
  } catch (err) {
    console.error("Login error:", err);
    res.status(500).json({ error: "Internal server error during login" });
  }
});

// POST /api/auth/refresh
router.post("/refresh", async (req: Request, res: Response): Promise<void> => {
  const token = req.cookies?.refreshToken as string | undefined;

  if (!token) {
    res.status(401).json({ error: "Unauthorized: Missing refresh token cookie" });
    return;
  }

  const refreshSecret = process.env.JWT_REFRESH_SECRET;
  if (!refreshSecret) {
    res.status(500).json({ error: "Server misconfiguration: JWT_REFRESH_SECRET not set" });
    return;
  }

  try {
    const decoded = jwt.verify(token, refreshSecret, {
      algorithms: ["HS256"],
    }) as RefreshPayload;

    const user = await prisma.user.findUnique({
      where: { id: decoded.userId },
      select: { id: true, email: true },
    });

    if (!user) {
      res.clearCookie("refreshToken");
      res.status(401).json({ error: "Unauthorized: User account no longer exists" });
      return;
    }

    const accessToken = issueTokens(user, res);
    res.status(200).json({ accessToken });
  } catch {
    res.clearCookie("refreshToken");
    res.status(401).json({ error: "Unauthorized: Invalid or expired refresh token" });
  }
});

// POST /api/auth/logout
router.post("/logout", (_req: Request, res: Response): void => {
  res.clearCookie("refreshToken");
  res.status(200).json({ message: "Logged out successfully" });
});

export default router;
