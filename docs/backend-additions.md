# Backend additions (new endpoints)
All need `Authorization: Bearer <accessToken>`. Errors: `{ "error": string }`.
- `GET /api/exercises?q=&muscle=&equipment=&tier=` -> `{ exercises: [...] }`
- `POST /api/plans/generate` -> 201 `{ planId, sessions, rationale, guardrailLog[], usedLlm }`
  Pipeline: hard filter (equipment/level/injuries) -> cosine ranking -> optional LLM pick from allowed IDs only -> guardrails (max sets per session, min rest, 48h recovery check).
- `GET /api/sessions/calendar?start=YYYY-MM-DD&end=YYYY-MM-DD` -> `{ sessions: [{ id, title, scheduledDate, status }] }`
- `PATCH /api/sessions/:id/reschedule` `{ scheduledDate: ISO }` -> `{ session }`
- `GET /api/sessions/:id` -> session with plannedExercises and exercise details
Setup: add `"seed": "node --env-file=.env prisma/seed.ts"` to backend/package.json scripts, then `npm run seed`.
Optional: `OPENAI_API_KEY` (and `OPENAI_MODEL`) in backend/.env enables the LLM selection step; without it the deterministic selection is used.
