# Algorhythm API Contracts (v1)

Base URL: `http://localhost:5000/api`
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
