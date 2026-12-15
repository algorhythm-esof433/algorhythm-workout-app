// DEV-ONLY stand-in so the AI engine can be tested before Hamid's full catalog (100+) exists.
// Run: npx tsx prisma/seed-dev.ts   (do NOT ship this as the real seed)
import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();

type Row = [name: string, primary: string, secondary: string[], equipment: string, difficulty: number, pattern: string, joints: string[], goals: string[]];
const H = ['hypertrophy'], S = ['strength', 'hypertrophy'], E = ['endurance', 'fat_loss'], A = ['hypertrophy', 'endurance', 'fat_loss'];

const rows: Row[] = [
  ['Push-Up', 'chest', ['triceps', 'shoulders'], 'bodyweight', 1, 'horizontal_push', ['shoulder', 'wrist'], A],
  ['Dumbbell Bench Press', 'chest', ['triceps', 'shoulders'], 'dumbbells', 1, 'horizontal_push', ['shoulder'], S],
  ['Barbell Bench Press', 'chest', ['triceps', 'shoulders'], 'barbell', 2, 'horizontal_push', ['shoulder', 'elbow'], S],
  ['One-Arm Dumbbell Row', 'back', ['biceps'], 'dumbbells', 1, 'horizontal_pull', ['elbow'], S],
  ['Lat Pulldown', 'back', ['biceps'], 'machines', 1, 'vertical_pull', ['shoulder', 'elbow'], H],
  ['Pull-Up', 'back', ['biceps', 'core'], 'bodyweight', 2, 'vertical_pull', ['shoulder', 'elbow'], S],
  ['Dumbbell Shoulder Press', 'shoulders', ['triceps'], 'dumbbells', 1, 'vertical_push', ['shoulder'], S],
  ['Dumbbell Lateral Raise', 'shoulders', [], 'dumbbells', 1, 'isolation', ['shoulder'], H],
  ['Dumbbell Curl', 'biceps', [], 'dumbbells', 1, 'isolation', ['elbow'], H],
  ['Cable Curl', 'biceps', [], 'cables', 1, 'isolation', ['elbow'], H],
  ['Triceps Pushdown', 'triceps', [], 'cables', 1, 'isolation', ['elbow'], H],
  ['Bench Dip', 'triceps', ['chest', 'shoulders'], 'bodyweight', 1, 'horizontal_push', ['shoulder', 'wrist'], E],
  ['Bodyweight Squat', 'quads', ['glutes'], 'bodyweight', 1, 'squat', ['knee'], E],
  ['Goblet Squat', 'quads', ['glutes', 'core'], 'dumbbells', 1, 'squat', ['knee'], A],
  ['Barbell Back Squat', 'quads', ['glutes', 'hamstrings', 'core'], 'barbell', 2, 'squat', ['knee', 'lower_back'], S],
  ['Leg Press', 'quads', ['glutes'], 'machines', 1, 'squat', ['knee'], H],
  ['Dumbbell Romanian Deadlift', 'hamstrings', ['glutes', 'back'], 'dumbbells', 1, 'hinge', ['lower_back'], S],
  ['Seated Leg Curl', 'hamstrings', [], 'machines', 1, 'isolation', ['knee'], H],
  ['Glute Bridge', 'glutes', ['hamstrings'], 'bodyweight', 1, 'hinge', [], A],
  ['Barbell Hip Thrust', 'glutes', ['hamstrings'], 'barbell', 2, 'hinge', ['hip'], S],
  ['Standing Calf Raise', 'calves', [], 'bodyweight', 1, 'isolation', ['ankle'], E],
  ['Machine Calf Raise', 'calves', [], 'machines', 1, 'isolation', ['ankle'], H],
  ['Plank', 'core', ['shoulders'], 'bodyweight', 1, 'core', [], E],
  ['Cable Crunch', 'core', [], 'cables', 1, 'core', [], H],
  ['Dumbbell Walking Lunge', 'quads', ['glutes', 'hamstrings'], 'dumbbells', 1, 'lunge', ['knee'], A],
  ['Cable Row', 'back', ['biceps'], 'cables', 1, 'horizontal_pull', ['elbow'], H],
  ['Incline Dumbbell Press', 'chest', ['shoulders', 'triceps'], 'dumbbells', 2, 'horizontal_push', ['shoulder'], H],
  ['Dead Bug', 'core', [], 'bodyweight', 1, 'core', [], E],
];

async function main() {
  await prisma.exercise.createMany({
    skipDuplicates: true,
    data: rows.map(([name, primaryMuscle, secondaryMuscles, equipment, difficulty, movementPattern, stressedJoints, goalTags]) => ({
      name, primaryMuscle, secondaryMuscles, equipment, difficulty, movementPattern, stressedJoints, goalTags,
      isCompound: movementPattern !== 'isolation',
    })),
  });
  console.log(`Seeded up to ${rows.length} dev exercises`);
}
main().finally(() => prisma.$disconnect());
