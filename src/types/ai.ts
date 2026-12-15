export const MUSCLES = ['chest','back','shoulders','biceps','triceps','quads','hamstrings','glutes','calves','core'] as const;
export type Muscle = (typeof MUSCLES)[number];

export const GOALS = ['hypertrophy','strength','fat_loss','endurance'] as const;
export type Goal = (typeof GOALS)[number];

export const TIERS = ['beginner','intermediate','advanced'] as const;
export type Tier = (typeof TIERS)[number];
export const TIER_LEVEL: Record<Tier, number> = { beginner: 1, intermediate: 2, advanced: 3 };

export const EQUIPMENT = ['bodyweight','dumbbells','barbell','cables','machines'] as const;

export type PivotReason = 'EQUIPMENT_TAKEN' | 'JOINT_DISCOMFORT' | 'SHORT_ON_TIME';

export interface ExerciseRow {
  id: number;
  name: string;
  primaryMuscle: string;
  secondaryMuscles: string[];
  equipment: string;
  difficulty: number;
  goalTags: string[];
  movementPattern: string;
  stressedJoints: string[];
}

export interface AiUserProfile {
  goal: Goal;
  experience: Tier;
  equipment: string[];      // may contain 'full_gym'
  daysPerWeek: number;
  availableDays: number[];  // ISO 1..7
  age: number;
}

export interface ScoredExercise { exercise: ExerciseRow; score: number }

export interface PlannedExercise {
  exerciseId: number;
  sets: number;
  repsMin: number;
  repsMax: number;
  restSeconds: number;
  targetRpe?: number;
}
export interface PlannedSession {
  dayOfWeek: number;
  title: string;
  focus: string;
  exercises: PlannedExercise[];
}
export interface MicrocyclePlan { rationale: string; sessions: PlannedSession[] }

export interface GuardrailCheck {
  rule: string;
  status: 'PASSED' | 'CLAMPED' | 'REJECTED';
  detail: string;
}
