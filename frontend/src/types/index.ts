// Values follow backend/prisma/schema.prisma (FitnessGoal, ExperienceLevel, SessionStatus)
// and the equipment names used in prisma/seed.ts.
export type Goal = "HYPERTROPHY" | "STRENGTH" | "WEIGHT_LOSS" | "ENDURANCE" | "GENERAL_FITNESS";
export type Tier = "BEGINNER" | "INTERMEDIATE" | "ADVANCED";
export type Equipment = "BODYWEIGHT" | "DUMBBELL" | "BARBELL" | "CABLE" | "MACHINE";
// GET /api/users/me -> { user }; the profile fields stay null until onboarding is done.
export interface User {
  id: string;
  email: string;
  fullName?: string | null;
  experienceLevel?: Tier | null;
  goal?: Goal | null;
  age?: number | null;
  heightCm?: number | null;
  weightKg?: number | null;
  availableEquipment?: Equipment[];
  injuryContraindications?: string[];
  daysPerWeek?: number | null;
  createdAt?: string;
}
export interface Onboarding { age: number; gender: string; heightCm: number; weightKg: number; goal: Goal; tier: Tier; equipment: Equipment[]; daysPerWeek: number; disclaimerAccepted: boolean }
export interface Session {
  id: string;
  title: string;
  focus: "upper" | "lower" | "push" | "pull" | "legs" | "full";
  date: string; // YYYY-MM-DD
  status: "SCHEDULED" | "IN_PROGRESS" | "COMPLETED" | "SKIPPED";
}
