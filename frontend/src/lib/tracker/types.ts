// Types for the Gym-Floor Tracker, Exercise Library and Analytics screens.
// Field names follow backend/prisma/schema.prisma and docs/api-contracts.md
// (setNumber, actualWeight, actualReps, actualRpe, targetSets, restSeconds …).

export const MUSCLES = ["CHEST", "BACK", "SHOULDERS", "BICEPS", "TRICEPS", "CORE", "QUADS", "HAMSTRINGS", "GLUTES", "CALVES"] as const;
export type Muscle = (typeof MUSCLES)[number];

// Equipment values agreed in the team chat for prisma/seed.ts
export const EQUIPMENT = ["BODYWEIGHT", "DUMBBELL", "BARBELL", "CABLE", "MACHINE"] as const;
export type Equipment = (typeof EQUIPMENT)[number];

export type Difficulty = 1 | 2 | 3; // 1 = beginner, 2 = intermediate, 3 = advanced
export type SessionStatus = "SCHEDULED" | "IN_PROGRESS" | "COMPLETED" | "SKIPPED";
export type PivotReason = "EQUIPMENT_TAKEN" | "JOINT_DISCOMFORT" | "SHORT_ON_TIME";

export interface Exercise {
  id: string;
  name: string;
  nameTr?: string;
  primaryMuscle: Muscle;
  secondaryMuscles: Muscle[];
  movementPattern: string;
  equipment: Equipment;
  difficultyTier: Difficulty;
  instructions: string; // steps separated by "\n"
  instructionsTr?: string;
  videoUrl?: string | null;
  stressedJoints?: string[];
}

export interface PlannedExercise {
  id: string;
  exerciseId: string;
  exercise: Exercise;
  orderIndex: number;
  targetSets: number;
  targetReps: string; // e.g. "8-10"
  targetWeight?: number | null;
  targetRpe: number;
  restSeconds: number;
  coachNote?: string | null;
}

export interface WorkoutSessionDetail {
  id: string;
  title: string;
  scheduledDate: string;
  status: SessionStatus;
  plannedExercises: PlannedExercise[];
  /** set by an approved FR6 proposal, e.g. "DELOAD:15" (lib/ai.ts adaptationNote) */
  adaptationNotes?: string | null;
}

export interface SetLog {
  exerciseId: string;
  setNumber: number;
  actualWeight: number;
  actualReps: number;
  actualRpe: number;
  notes?: string;
  loggedAt?: string;
}

export interface HistorySession {
  id: string;
  title: string;
  scheduledDate: string;
  status: SessionStatus;
  completedAt?: string | null;
  logs: SetLog[];
}

export interface BodyMetric {
  recordedAt: string;
  weightKg: number;
}

export interface MetricsResponse {
  heightCm: number;
  metrics: BodyMetric[];
}

export interface CompleteResponse {
  session?: { id: string; status: SessionStatus };
  adaptationNotes?: string | null;
}

export interface PivotResult {
  action: "SWAP" | "TRIM";
  to?: Exercise;
  matchScore?: number;
  alternatives?: { exercise: Exercise; score: number }[];
  trimmed?: number;
}

/** Where a screen's data came from: the real API, or demo data because the API was not reachable. */
export type Source = "api" | "demo";
