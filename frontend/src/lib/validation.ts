// Sign-up / log-in rules. They match backend/src/routes/auth.routes.ts, so the form can show
// the same error under the field before anything is sent. Each check returns an error code
// (translated in lib/i18n/messages.ts as "v.<CODE>") or null.

export type FieldErrors = Partial<Record<"fullName" | "email" | "password" | "confirm" | "consent" | "form", string>>;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const NAME = /^\p{L}[\p{L}\p{M}' .-]*$/u;

export function checkName(v: string) {
  const s = v.trim();
  if (!s) return "NAME_REQUIRED";
  if (s.length < 2) return "NAME_TOO_SHORT";
  if (s.length > 60) return "NAME_TOO_LONG";
  if (!NAME.test(s)) return "NAME_INVALID";
  return null;
}

export function checkEmail(v: string) {
  const s = v.trim();
  if (!s) return "EMAIL_REQUIRED";
  if (s.length > 254) return "EMAIL_TOO_LONG";
  if (!EMAIL.test(s)) return "EMAIL_INVALID";
  return null;
}

/** The individual password rules, for the live checklist under the field. */
export function passwordRules(v: string) {
  return {
    length: v.length >= 8,
    letter: /\p{L}/u.test(v),
    number: /\d/.test(v),
  };
}

export function checkNewPassword(v: string, email = "") {
  if (!v) return "PASSWORD_REQUIRED";
  if (v.length < 8) return "PASSWORD_TOO_SHORT";
  if (new TextEncoder().encode(v).length > 72) return "PASSWORD_TOO_LONG"; // bcrypt limit
  const r = passwordRules(v);
  if (!r.letter || !r.number) return "PASSWORD_WEAK";
  if (v.trim() !== v) return "PASSWORD_SPACES";
  if (email && v.toLowerCase() === email.trim().toLowerCase()) return "PASSWORD_IS_EMAIL";
  return null;
}

export function checkConfirm(password: string, confirm: string) {
  if (!confirm) return "CONFIRM_REQUIRED";
  return confirm === password ? null : "CONFIRM_MISMATCH";
}

/** 0–4, for the strength bar. Length and variety both count. */
export function passwordScore(v: string) {
  if (!v) return 0;
  let s = 0;
  if (v.length >= 8) s++;
  if (v.length >= 12) s++;
  if (/\p{L}/u.test(v) && /\d/.test(v)) s++;
  if (/[^\p{L}\d]/u.test(v) || (/\p{Lu}/u.test(v) && /\p{Ll}/u.test(v))) s++;
  return Math.min(4, s);
}

// ---- onboarding: same limits as backend/src/routes/user.routes.ts ----
export const ONBOARDING_LIMITS = {
  age: { min: 13, max: 100 },
  heightCm: { min: 100, max: 250 },
  weightKg: { min: 30, max: 300 },
  days: { min: 2, max: 6 },
} as const;

/** Reads "72,5" or "72.5" as 72.5; empty or not a number gives null. */
export function parseNum(v: string): number | null {
  const s = v.trim().replace(",", ".");
  if (!s) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

export function checkAge(v: string) {
  const n = parseNum(v);
  if (n === null) return v.trim() ? "AGE_INT" : "AGE_REQUIRED";
  if (!Number.isInteger(n)) return "AGE_INT";
  if (n < ONBOARDING_LIMITS.age.min || n > ONBOARDING_LIMITS.age.max) return "AGE_RANGE";
  return null;
}

export function checkHeight(v: string) {
  const n = parseNum(v);
  if (n === null) return "HEIGHT_REQUIRED";
  if (n < ONBOARDING_LIMITS.heightCm.min || n > ONBOARDING_LIMITS.heightCm.max) return "HEIGHT_RANGE";
  return null;
}

export function checkWeight(v: string) {
  const n = parseNum(v);
  if (n === null) return "WEIGHT_REQUIRED";
  if (n < ONBOARDING_LIMITS.weightKg.min || n > ONBOARDING_LIMITS.weightKg.max) return "WEIGHT_RANGE";
  return null;
}
