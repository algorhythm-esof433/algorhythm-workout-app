# API contracts (Frontend <-> Backend)
Base URL: `NEXT_PUBLIC_API_URL`. All routes except register/login need `Authorization: Bearer <jwt>`. Errors: `{ "message": string }`.

## Auth (Ahmad)
- `POST /api/auth/register` `{email,password}` -> `{token,user:{id,email,onboarded}}`
- `POST /api/auth/login` `{email,password}` -> same as register
- `GET /api/auth/me` -> `{id,email,onboarded}`
- `PUT /api/auth/profile` `{age,gender,heightCm,weightKg,goal,tier,equipment[],daysPerWeek,disclaimerAccepted}` -> `{ok:true}`
  - goal: hypertrophy|strength|fat_loss|endurance; tier: beginner|intermediate|advanced
  - equipment: bodyweight|dumbbells|barbell|cables|full_gym

## Plans (Ihab / Hamid)
- `POST /api/plans/generate` `{}` -> `{planId}`
- `GET /api/plans/calendar` -> `Session[]`
  - Session: `{id,title,focus:"upper"|"lower"|"push"|"pull"|"legs"|"full",date:"YYYY-MM-DD",status:"scheduled"|"done"|"missed"}`
- `PATCH /api/plans/calendar-move` `{sessionId,date}` -> `{ok:true}`

Change a contract = open a PR editing this file and tag the other side.
