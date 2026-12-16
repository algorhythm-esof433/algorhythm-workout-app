// Values follow backend/prisma/schema.prisma (FitnessGoal, ExperienceLevel, SessionStatus)
// and the equipment names used in prisma/seed.ts.
export type Goal = "HYPERTROPHY" | "STRENGTH" | "WEIGHT_LOSS" | "ENDURANCE" | "GENERAL_FITNESS";
export type Tier = "BEGINNER" | "INTERMEDIATE" | "ADVANCED";
export type Equipment = "BODYWEIGHT" | "DUMBBELL" | "BARBELL" | "CABLE" | "MACHINE";
export interface User {
  id: string;
  email: string;
  fullName?: string;
  experienceLevel?: Tier;
  goal?: Goal;
}
export interface Onboarding { age: number; gender: string; heightCm: number; weightKg: number; goal: Goal; tier: Tier; equipment: Equipment[]; daysPerWeek: number; disclaimerAccepted: boolean }
export interface Session {
  id: string;
  title: string;
  focus: "upper" | "lower" | "push" | "pull" | "legs" | "full";
  date: string; // YYYY-MM-DD
  status: "SCHEDULED" | "IN_PROGRESS" | "COMPLETED" | "SKIPPED";
}
