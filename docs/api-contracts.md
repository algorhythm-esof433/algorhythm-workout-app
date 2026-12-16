# Algorhythm API Contracts (v1)

Base URL: `http://localhost:5001/api` (PORT=5001 in backend/.env)
Protected routes require header: `Authorization: Bearer <accessToken>`

## 1. Authentication & Security (Track A)
- POST /api/auth/register -> Body: { email, password, fullName } -> 201: { accessToken, user }
- POST /api/auth/login -> Body: { email, password } -> 200: { accessToken, user } + HttpOnly refresh cookie
- GET /api/users/me (Protected) -> 200: { user, activePlan }
- PUT /api/users/onboarding (Protected) -> Body: { age, weightKg, heightCm, experienceLevel, goal, availableEquipment, injuryContraindications, daysPerWeek }

## 2. AI Workout Generation & Quick Pivot (Track B)
- POST /api/workouts/generate (Protected) -> 201: Full WorkoutPlan with sessions & plannedExercises
- POST /api/workouts/swap-exercise (Protected) -> Body: { exerciseId, excludedEquipment } -> 200: { alternatives }

## 3. Gym-Floor Execution & Adaptation (Frontend + Track B)
- GET /api/sessions/calendar?start=YYYY-MM-DD&end=YYYY-MM-DD (Protected) -> 200: { sessions }
- POST /api/sessions/:id/complete (Protected) -> Body: { logs: [{ exerciseId, setNumber, actualWeight, actualReps, actualRpe }] } -> 200: { session, adaptationNotes }

## 3b. Adaptive feedback, FR6 (works without an OpenAI key)
- GET /api/ai/check (Protected) -> 200: { proposals: [{ id, code, action, trigger, rationale, params, evidence, status, createdAt }] }
  - Runs the rules on the active plan and stores each new finding once. code: HIGH_FATIGUE | MISSED_STREAK | FAILED_REPS | PLATEAU; action: DELOAD | REDUCE_VOLUME | REDUCE_LOAD | SWAP_EXERCISE
- POST /api/ai/proposals/:id/approve (Protected) -> 200: { applied, sessionsUpdated } | 404 (not yours) | 409 { code: "ALREADY_RESOLVED" }
  - Changes only SCHEDULED sessions from today on and writes WorkoutSession.adaptationNotes, e.g. "DELOAD:15"
- POST /api/ai/proposals/:id/dismiss (Protected) -> 200: { dismissed: true } | 404 | 409

## 4. Gym-Floor Tracker, Exercise Library & Analytics (frontend: Gym-Floor Tracker & Analytics UI)
The screens `/dashboard`, `/dashboard/calendar`, `/dashboard/workout/[id]`, `/dashboard/library` and `/dashboard/analytics`
call the endpoints below (client code: `frontend/src/lib/tracker/api.ts`). If the backend cannot be reached, or
`NEXT_PUBLIC_DEMO=1`, a screen falls back to demo data and shows a "Demo data" badge.
Field names follow `backend/prisma/schema.prisma`. Equipment values: `BODYWEIGHT | DUMBBELL | BARBELL | CABLE | MACHINE`.
All need `Authorization: Bearer <accessToken>`. Errors: `{ "error": string }`.

From `feature/frontend-scaffold` (Ahmad, `backend/src/routes/{exercise,session,plan}.routes.ts`), used as is:
- GET /api/exercises?q=&muscle=&equipment=&tier= -> 200: { exercises: [{ id, name, primaryMuscle, secondaryMuscles, movementPattern, equipment, difficultyTier, contraindications, instructions }] }
  The UI fills Turkish names, missing step-by-step instructions and joints from its local catalog, matched by `name`.
- GET /api/sessions/:id (owner only) -> 200: { session: { id, title, scheduledDate, status, plannedExercises: [{ id, exerciseId, orderIndex, targetSets, targetReps, targetWeight, targetRpe, restSeconds, exercise: { name, primaryMuscle, equipment, instructions } }] } }
- GET /api/sessions/calendar?start=YYYY-MM-DD&end=YYYY-MM-DD -> 200: { sessions: [{ id, title, scheduledDate, status }] }
- PATCH /api/sessions/:id/reschedule  Body: { scheduledDate: ISO } -> 200: { session }
- POST /api/plans/generate -> 201: { planId, sessions, rationale, guardrailLog, usedLlm }

Added in `backend/src/routes/tracker.routes.ts` (mounted with `app.use("/api", trackerRoutes)`):
- POST /api/sessions/:id/complete (owner only)  Body: { logs: [{ exerciseId, setNumber, actualWeight, actualReps, actualRpe, notes? }] }
  notes: optional, at most 200 characters, stored on ExerciseLog.notes and returned by /history and /exercises/last-sets.
  -> 200: { session: { id, status: "COMPLETED", completedAt, sessionRpe }, adaptationNotes }
  Replaces the session's ExerciseLog rows (safe to resend), sets `sessionRpe` = average RPE and stores a UserMetric row
  with `estimatedOneRepMax` (best Epley e1RM per exercise name) and `fatigueScore`. 400 on an unknown exerciseId.
- GET /api/history?weeks=8 -> 200: { sessions: [{ id, title, scheduledDate, status, completedAt, logs: [{ exerciseId, setNumber, actualWeight, actualReps, actualRpe, loggedAt }] }] }
  From the Monday `weeks - 1` weeks ago to the end of this week, so this week's upcoming sessions are included.
  Analytics (volume load, adherence, streak, muscle balance, e1RM trend) is computed on the client from this list.
  (Not `/api/sessions/history`: that path would be caught by `GET /api/sessions/:id`.)
- GET /api/exercises/last-sets?ids=<id,id>&exclude=<sessionId> -> 200: { lastSets: { [exerciseId]: [{ exerciseId, setNumber, actualWeight, actualReps, actualRpe, loggedAt }] } }
  The sets from the user's latest completed session with each exercise ("ghost previous set" placeholders).
- GET /api/users/metrics -> 200: { heightCm, metrics: [{ recordedAt, weightKg }] }
  UserMetric rows with a weight; until there are any, the onboarding weight is returned as the first point.

Quick Pivot (FR5), in `backend/src/routes/tracker.routes.ts`:
- POST /api/sessions/:id/pivot  Body: { sessionExerciseId, reason: "EQUIPMENT_TAKEN" | "JOINT_DISCOMFORT" | "SHORT_ON_TIME" }
  -> 200: { action: "SWAP", to, matchScore, alternatives: [{ exercise, score }] } | { action: "TRIM", trimmed }
  -> 404 { code: "NO_MATCH" } when nothing safe fits; 409 { code: "SESSION_COMPLETED" }
  Candidates: same primary muscle, equipment the user has (bodyweight always), none of the user's injuryContraindications;
  "Equipment taken" needs other equipment, "Joint discomfort" needs a movement without the current one's contraindications.
  Ranked by cosine similarity: half Exercise.featureVector, half a vector of muscles + movement pattern + difficulty. Nothing is saved.
- POST /api/sessions/:id/pivot/apply  Body: { sessionExerciseId, exerciseId } -> 200: { plannedExercise }
  Saves the picked swap on the PlannedExercise, so the session still shows it after a reload.
  `ai.routes.ts` (Track C) has its own /pivot; if it is mounted later, keep only one of the two.
