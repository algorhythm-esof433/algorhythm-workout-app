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

## 4. Gym-Floor Tracker, Exercise Library & Analytics (frontend: Gym-Floor Tracker & Analytics UI)
The screens `/dashboard/workout/[id]`, `/dashboard/library` and `/dashboard/analytics` call the endpoints below.
Until an endpoint exists, the screen falls back to demo data and shows a "Demo data" badge (see `frontend/src/lib/tracker/api.ts`).
Field names follow `backend/prisma/schema.prisma`. Equipment values: `BODYWEIGHT | DUMBBELL | BARBELL | CABLE | MACHINE`.

Already in this document (used as is):
- POST /api/sessions/:id/complete (Protected) -> Body: { logs: [{ exerciseId, setNumber, actualWeight, actualReps, actualRpe }] } -> 200: { session, adaptationNotes }

Already in `backend/src/routes/ai.routes.ts` (used as is):
- POST /api/sessions/:id/pivot (Protected) -> Body: { sessionExerciseId, reason: "EQUIPMENT_TAKEN" | "JOINT_DISCOMFORT" | "SHORT_ON_TIME" } -> 200: { action: "SWAP", to, matchScore, alternatives } | { action: "TRIM", trimmed }

Requested (new):
- GET /api/exercises (Protected) -> 200: { exercises: [{ id, name, primaryMuscle, secondaryMuscles, movementPattern, equipment, difficultyTier, instructions, videoUrl }] }
  Optional query: ?q=&muscle=&equipment=&difficulty= (the UI also filters on the client, so returning all rows is fine).
  `instructions` = steps separated by "\n". Optional `nameTr` / `instructionsTr` are shown when the UI language is Turkish.
- GET /api/sessions/:id (Protected, owner only) -> 200: { session: { id, title, scheduledDate, status, plannedExercises: [{ id, exerciseId, exercise, orderIndex, targetSets, targetReps, targetWeight, targetRpe, restSeconds }] } }
- GET /api/exercises/last-sets?ids=<exerciseId,exerciseId> (Protected) -> 200: { lastSets: { [exerciseId]: [{ exerciseId, setNumber, actualWeight, actualReps, actualRpe }] } }
  The sets from the user's most recent completed session for each exercise ("ghost previous set" placeholders).
- GET /api/sessions/history?weeks=8 (Protected) -> 200: { sessions: [{ id, title, scheduledDate, status, completedAt, logs: [{ exerciseId, setNumber, actualWeight, actualReps, actualRpe }] }] }
  Analytics (volume load, adherence, streak, muscle balance, e1RM trend) is computed on the client from this list.
- GET /api/users/metrics (Protected) -> 200: { heightCm, metrics: [{ recordedAt, weightKg }] }   (rows from UserMetric)
