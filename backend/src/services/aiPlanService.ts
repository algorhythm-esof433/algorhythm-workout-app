import { z } from 'zod';
import type { ChatCompletionMessageParam } from 'openai/resources/chat/completions';
import { prisma } from '../config/db';
import { openai, MODEL } from '../config/openai';
import { AiUserProfile, ExerciseRow, GuardrailCheck, MicrocyclePlan, PlannedExercise, ScoredExercise, Tier, Goal } from '../types/ai';
import { selectCandidates } from './similarityService';
import { applyGuardrails } from './guardrailService';

const MAX_ATTEMPTS = 3;

/* ───────── STAGE 2 – strict JSON Schema (IDs are an ENUM of the pre-filtered set) ───────── */
export function buildPlanJsonSchema(allowedIds: number[], allowedDays: number[]) {
  return {
    type: 'object', additionalProperties: false, required: ['rationale', 'sessions'],
    properties: {
      rationale: { type: 'string' },
      sessions: {
        type: 'array',
        items: {
          type: 'object', additionalProperties: false, required: ['dayOfWeek', 'title', 'focus', 'exercises'],
          properties: {
            dayOfWeek: { type: 'integer', enum: allowedDays },
            title: { type: 'string' },
            focus: { type: 'string' },
            exercises: {
              type: 'array',
              items: {
                type: 'object', additionalProperties: false,
                required: ['exerciseId', 'sets', 'repsMin', 'repsMax', 'restSeconds'],
                properties: {
                  exerciseId: { type: 'integer', enum: allowedIds },
                  sets: { type: 'integer' }, repsMin: { type: 'integer' },
                  repsMax: { type: 'integer' }, restSeconds: { type: 'integer' },
                },
              },
            },
          },
        },
      },
    },
  } as const;
}

// Second line of defence: Zod re-validates what came back (never trust the wire)
const PlanZ = z.object({
  rationale: z.string(),
  sessions: z.array(z.object({
    dayOfWeek: z.number().int(), title: z.string(), focus: z.string(),
    exercises: z.array(z.object({
      exerciseId: z.number().int(), sets: z.number().int(), repsMin: z.number().int(),
      repsMax: z.number().int(), restSeconds: z.number().int(),
    })),
  })),
});

const SYSTEM_PROMPT = `You are a strength-training programmer. Design ONE training week (a microcycle).
Rules:
- Use ONLY exercise IDs from the provided candidate list.
- Use at most the requested number of training days, and only the allowed days.
- Never train the same primary muscle on consecutive days.
- Match sets/reps/rest to the user's goal and experience. Keep each session 4-7 exercises.
- "rationale", "title" and "focus" must be short, plain training descriptions. Do NOT give medical advice, diagnoses or guarantees.`;

function userPrompt(p: AiUserProfile, c: ScoredExercise[]) {
  return JSON.stringify({
    athlete: { goal: p.goal, experience: p.experience, trainingDaysPerWeek: p.daysPerWeek, allowedDays: p.availableDays },
    candidateExercises: c.map(({ exercise: e, score }) => ({
      id: e.id, name: e.name, primary: e.primaryMuscle, secondary: e.secondaryMuscles,
      equipment: e.equipment, pattern: e.movementPattern, difficulty: e.difficulty, match: +score.toFixed(3),
    })),
  });
}

export class PlanGenerationError extends Error {
  constructor(public issues: string[]) { super(`AI plan failed validation after ${MAX_ATTEMPTS} attempts: ${issues.join(' | ')}`); }
}

export async function generateMicrocycle(profile: AiUserProfile, candidates: ScoredExercise[]) {
  const exMap = new Map<number, ExerciseRow>(candidates.map((c) => [c.exercise.id, c.exercise]));
  const schema = buildPlanJsonSchema([...exMap.keys()], profile.availableDays);
  const messages: ChatCompletionMessageParam[] = [
    { role: 'system', content: SYSTEM_PROMPT },
    { role: 'user', content: userPrompt(profile, candidates) },
  ];
  const t0 = Date.now();
  let issues: string[] = [];

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    const res = await openai.chat.completions.create({
      model: MODEL, temperature: 0.4, messages,
      response_format: { type: 'json_schema', json_schema: { name: 'microcycle_plan', strict: true, schema: schema as any } },
    });
    const msg = res.choices[0].message;
    if (msg.refusal) throw new PlanGenerationError([`Model refusal: ${msg.refusal}`]);

    let parsed: MicrocyclePlan;
    try { parsed = PlanZ.parse(JSON.parse(msg.content ?? '')); }
    catch (e) { issues = [`Schema/Zod validation failed: ${(e as Error).message}`]; continue; }

    const g = applyGuardrails(parsed, {
      tier: profile.experience, goal: profile.goal, exercises: exMap,
      daysPerWeek: profile.daysPerWeek, availableDays: profile.availableDays,
    });
    if (g.passed) {
      return { plan: g.plan, checks: g.checks, attempts: attempt, latencyMs: Date.now() - t0 };
    }
    issues = g.issues;
    messages.push({ role: 'assistant', content: msg.content ?? '' });
    messages.push({ role: 'user', content: `Your plan violated these rules, fix them and return the full plan again:\n- ${issues.join('\n- ')}` });
  }
  throw new PlanGenerationError(issues);
}

/* ───────── Deterministic periodisation: 1 microcycle → N weeks ───────── */
const WEEK_MODS = [
  { mult: 1.0, rpe: 7.0 }, { mult: 1.0, rpe: 7.5 }, { mult: 1.0, rpe: 8.0 }, { mult: 0.7, rpe: 6.0 }, // week 4 = planned deload
];
const addDays = (d: Date, n: number) => new Date(d.getTime() + n * 86_400_000);
function nextMonday(from: Date) {
  const d = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), from.getUTCDate()));
  const dow = d.getUTCDay() || 7;                 // 1..7
  return addDays(d, dow === 1 ? 0 : 8 - dow);
}

export function expandMesocycle(plan: MicrocyclePlan, weeks: number, tier: Tier, startDate = new Date()) {
  const monday = nextMonday(startDate);
  const out: { weekNumber: number; scheduledDate: Date; title: string; focus: string; exercises: PlannedExercise[] }[] = [];
  for (let w = 1; w <= weeks; w++) {
    const mod = WEEK_MODS[(w - 1) % WEEK_MODS.length];
    for (const s of plan.sessions) {
      out.push({
        weekNumber: w,
        scheduledDate: addDays(monday, (w - 1) * 7 + (s.dayOfWeek - 1)),
        title: s.title, focus: s.focus,
        exercises: s.exercises.map((e) => ({
          ...e,
          sets: mod.mult === 1 ? e.sets : Math.max(2, Math.round(e.sets * mod.mult)),
          targetRpe: Math.min(mod.rpe, tier === 'beginner' ? 8 : 9),
        })),
      });
    }
  }
  return out;
}

/* ───────── Orchestrator used by POST /api/plans/generate ───────── */
export async function generateAndSavePlan(userId: number, weeks = 4) {
  const prof = await prisma.userProfile.findUnique({ where: { userId } });
  if (!prof) throw new Error('Complete onboarding before generating a plan');
  const profile: AiUserProfile = {
    goal: prof.goal as Goal, experience: prof.experience as Tier, equipment: prof.equipment,
    daysPerWeek: prof.daysPerWeek, availableDays: prof.availableDays, age: prof.age,
  };

  const all = (await prisma.exercise.findMany()) as ExerciseRow[];
  const candidates = selectCandidates(all, profile);                         // STAGE 1
  const { plan, checks, attempts, latencyMs } = await generateMicrocycle(profile, candidates); // STAGE 2 + 3
  const sessions = expandMesocycle(plan, weeks, profile.experience);

  const saved = await prisma.$transaction(async (tx) => {
    await tx.workoutPlan.updateMany({ where: { userId, status: 'ACTIVE' }, data: { status: 'ARCHIVED' } });
    const p = await tx.workoutPlan.create({ data: { userId, weeks, status: 'ACTIVE' } });
    for (const s of sessions) {
      await tx.workoutSession.create({
        data: {
          planId: p.id, weekNumber: s.weekNumber, scheduledDate: s.scheduledDate, title: s.title, focus: s.focus,
          exercises: { create: s.exercises.map((e, i) => ({
            exerciseId: e.exerciseId, orderIndex: i, targetSets: e.sets, repsMin: e.repsMin,
            repsMax: e.repsMax, restSeconds: e.restSeconds, targetRpe: e.targetRpe,
          })) },
        },
      });
    }
    await tx.aiDecisionLog.create({
      data: {
        userId, planId: p.id, kind: 'PLAN_GENERATION',
        payload: {
          stage1_similarity: { poolSize: all.length, candidates: candidates.map((c) => ({ id: c.exercise.id, name: c.exercise.name, score: +c.score.toFixed(4) })) },
          stage2_llm: { model: MODEL, schemaValidation: 'PASSED', attempts, latencyMs, rationale: plan.rationale },
          stage3_guardrails: checks as GuardrailCheck[],
        },
      },
    });
    return p;
  });
  return { planId: saved.id, weeks, sessionsCreated: sessions.length, attempts, latencyMs, guardrails: checks };
}
