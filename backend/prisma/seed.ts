import { PrismaClient, ExperienceTier } from '@prisma/client';

const prisma = new PrismaClient();

const exercises = [
  {
    name: 'Barbell Bench Press',
    primaryMuscle: 'Chest',
    secondaryMuscles: ['Front Delts', 'Triceps'],
    equipment: 'Barbell',
    difficulty: ExperienceTier.INTERMEDIATE,
    instructions: 'Lower the barbell under control to mid-chest, keep shoulder blades retracted, and press up smoothly.',
    videoUrl: null,
    embeddingVector: [0.9, 0.2, 0.7],
  },
  {
    name: 'Dumbbell Goblet Squat',
    primaryMuscle: 'Quadriceps',
    secondaryMuscles: ['Glutes', 'Core'],
    equipment: 'Dumbbells',
    difficulty: ExperienceTier.BEGINNER,
    instructions: 'Hold a dumbbell at chest height, sit back and down with upright torso, then drive through mid-foot.',
    videoUrl: null,
    embeddingVector: [0.3, 0.9, 0.5],
  },
  {
    name: 'Lat Pulldown',
    primaryMuscle: 'Back',
    secondaryMuscles: ['Biceps', 'Rear Delts'],
    equipment: 'Cables',
    difficulty: ExperienceTier.BEGINNER,
    instructions: 'Pull the bar toward upper chest by driving elbows down and back without excessive torso swing.',
    videoUrl: null,
    embeddingVector: [0.8, 0.3, 0.6],
  },
  {
    name: 'Romanian Deadlift',
    primaryMuscle: 'Hamstrings',
    secondaryMuscles: ['Glutes', 'Lower Back'],
    equipment: 'Barbell',
    difficulty: ExperienceTier.INTERMEDIATE,
    instructions: 'Hinge at the hips with soft knees until a hamstring stretch is felt, then return to standing.',
    videoUrl: null,
    embeddingVector: [0.4, 0.85, 0.65],
  },
  {
    name: 'Push-Up',
    primaryMuscle: 'Chest',
    secondaryMuscles: ['Front Delts', 'Triceps', 'Core'],
    equipment: 'Bodyweight',
    difficulty: ExperienceTier.BEGINNER,
    instructions: 'Keep body in a straight line from head to heels, lower chest near floor, and press back up.',
    videoUrl: null,
    embeddingVector: [0.85, 0.25, 0.4],
  },
];

async function main() {
  for (const item of exercises) {
    await prisma.exercise.upsert({
      where: { name: item.name },
      update: item,
      create: item,
    });
  }
  console.log(`Seeded ${exercises.length} verified exercises.`);
}

main()
  .catch((err) => {
    console.error('Seed error:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });