# Algorhythm frontend (Tier 1)
npm install && npm run dev  → http://localhost:3000
Set NEXT_PUBLIC_API_URL to the Express backend. Calendar falls back to mock data if the API is down.
Expected endpoints: POST /api/auth/register|login, GET /api/auth/me, PUT /api/auth/profile, GET /api/plans/calendar, PATCH /api/plans/calendar-move
