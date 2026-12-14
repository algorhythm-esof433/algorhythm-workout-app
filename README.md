# Algorhythm Workout App (Group 26)
Closed-loop AI workout planner. Monorepo: `frontend/` (Next.js + Tailwind), `backend/` (Express + Prisma, in progress), `docs/` (API contracts).

## Run the frontend
```
cd frontend
npm install
cp .env.example .env.local   # add NEXT_PUBLIC_DEMO=1 to browse without a backend
npm run dev
```
Open http://localhost:3000. API shapes: docs/api-contracts.md. Work on a branch and open a PR to main.
