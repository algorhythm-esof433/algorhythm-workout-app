# Algorhythm – AI-Powered Workout Planner (Group 26)

Algorhythm builds a personalised 4-week workout plan from a short onboarding, lets you train with a
gym-floor tracker (log sets, swap an exercise when a machine is taken) and shows your progress.
The whole interface works in **English and Turkish**.

ESOF433 Graduation Project, İstanbul Nişantaşı University.

---

## Contents
1. [Features](#features)
2. [Tech stack](#tech-stack)
3. [Repository layout](#repository-layout)
4. [Two ways to run it](#two-ways-to-run-it)
5. [Option A: demo mode (frontend only, 2 minutes)](#option-a-demo-mode-frontend-only)
6. [Option B: full stack with the real backend](#option-b-full-stack-with-the-real-backend)
7. [Environment variables](#environment-variables)
8. [Scripts](#scripts)
9. [API overview](#api-overview)
10. [Troubleshooting](#troubleshooting)
11. [Known limitations](#known-limitations)
12. [Working on the project](#working-on-the-project)

---

## Features

| | Feature | What you get |
|---|---|---|
| FR1 | Account and onboarding | Sign-up / log-in with JWT (access token + HttpOnly refresh cookie), four-step onboarding (body, goal and level, equipment and days, areas to avoid, health note), profile page to edit answers and change the password |
| FR2 | AI plan generation | A 4-week plan built from the profile: exercises that load an injured area are left out; an LLM can pick among safe candidates (optional), otherwise a rule-based picker is used |
| FR3 | Exercise library | 55 exercises with filters for muscle (optionally secondary muscles), equipment and level; detail view with instructions and a video demo |
| FR4 | Calendar | Week and month views, drag and drop to reschedule, warnings for heavy leg days back to back and for two workouts on one day |
| FR5 | Gym-floor tracker | Big set-logging rows (weight, reps, RPE, optional note), last time's sets as a hint, rest timer, progress saved on the device, workout summary, **Quick Pivot** (swap an exercise for a safe one that trains the same muscle) |
| FR6 | Adaptive feedback | After each workout the rules look at the logged sets (high fatigue, missed workouts, failed reps, plateau). The home screen shows the suggestion with its reason; nothing in the plan changes until you approve it |
| FR7 | Analytics | Weekly volume, strength trend (estimated 1RM), muscle balance, body-weight trend, BMI calculator |

---

## Tech stack

| Part | Technology |
|---|---|
| Frontend | Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4, Recharts, lucide-react |
| Backend | Node.js 22 (runs the TypeScript files directly), Express 5, Zod 4, JWT, bcrypt, Helmet, express-rate-limit |
| Database | PostgreSQL with Prisma 7 (driver adapter `@prisma/adapter-pg`) |
| CI | GitHub Actions: frontend build on every pull request |

---

## Repository layout

```
algorhythm-workout-app/
├── frontend/                 Next.js app
│   └── src/
│       ├── app/              pages: login, register, onboarding, dashboard/(calendar, workout, library, analytics, profile)
│       ├── components/       UI pieces (tracker rows, Quick Pivot, calendar, charts, BMI, profile)
│       └── lib/              API client, auth context, i18n (EN/TR), validation, tracker logic
├── backend/                  Express API
│   ├── prisma/               schema.prisma, seed.ts (55 exercises)
│   ├── src/
│   │   ├── routes/           auth, users, exercises, plans, sessions, tracker
│   │   ├── services/         plan generator, guardrails, similarity
│   │   ├── middleware/       JWT check
│   │   └── lib/prisma.ts     database client
│   ├── track-c-reference/    AI adaptation engine (reference code, not wired in yet)
│   └── postman/              Postman collection
└── docs/                     api-contracts.md, ER diagram, folder structure
```

---

## Two ways to run it

| | Option A: demo mode | Option B: full stack |
|---|---|---|
| Needs | Node.js only | Node.js + PostgreSQL |
| Data | Built-in sample data, nothing is saved | Real accounts, plans and logs in the database |
| Good for | A quick look, UI work, presentations | Testing the real flow end to end |
| URL | http://localhost:3000 | http://localhost:3000 (frontend) + http://localhost:5001 (API) |

**Prerequisites:** [Node.js 22](https://nodejs.org) or newer (check with `node --version`) and Git.

```bash
git clone https://github.com/algorhythm-esof433/algorhythm-workout-app.git
cd algorhythm-workout-app
```

---

## Option A: demo mode (frontend only)

```bash
cd frontend
npm install
cp .env.example .env.local        # Windows PowerShell: Copy-Item .env.example .env.local
npm run dev
```

`frontend/.env.example` already contains `NEXT_PUBLIC_DEMO=1`. Open **http://localhost:3000/dashboard**.
There is no log-in in demo mode: a sample user and sample workouts are shown, and changes are not saved.

---

## Option B: full stack with the real backend

Run the backend and the frontend in **two terminals**.

### 1. Install the backend

```bash
cd backend
npm install
```

### 2. Get a PostgreSQL database

Pick one:

- **Local, no install (recommended for development):** Prisma ships a local Postgres.
  Run this **before** you create `backend/.env` (if `.env` already sets `PORT`, `prisma dev` tries to use that port and fails):

  ```bash
  npx prisma dev --name algorhythm --detach
  ```

  It prints a URL like `postgres://postgres:postgres@localhost:51214/template1?sslmode=disable`.
  Use that URL (without anything after `sslmode=disable`) as `DATABASE_URL`.
  Later, `npx prisma dev ls` shows it again, and `npx prisma dev start algorhythm` starts it after a reboot.
- **Your own PostgreSQL** (installed locally, Docker, or a hosted one such as Neon):
  use its connection string, e.g. `postgresql://user:password@host:5432/algorhythm`.

> Use your own database for development. Never run `db push` or `seed` against a shared team database unless the team agreed to it.

### 3. Create `backend/.env`

```bash
cp .env.example .env              # Windows PowerShell: Copy-Item .env.example .env
```

Fill it in:

```env
DATABASE_URL="postgres://postgres:postgres@localhost:51214/template1?sslmode=disable"
JWT_SECRET="<64 random hex characters>"
JWT_REFRESH_SECRET="<another, different 64 random hex characters>"
PORT=5001
FRONTEND_URL="http://localhost:3000"
# OPENAI_API_KEY="sk-..."         optional, see Environment variables
```

Generate the two secrets with:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

`.env` is ignored by Git. Never commit it.

### 4. Create the tables and load the exercises

```bash
npx prisma db push        # creates / updates the tables from prisma/schema.prisma
npx prisma generate       # builds the Prisma client
npm run seed              # loads the 55 exercises (safe to run again)
```

You should see `Your database is now in sync…` and `Seeded 55 exercises`.

### 5. Start the API

```bash
npm run dev               # restarts on file changes
```

Check it: http://localhost:5001/api/health should answer `{"status":"ok",…}`.

### 6. Start the frontend (second terminal)

```bash
cd frontend
npm install
```

Create `frontend/.env.local` with demo mode **off**:

```env
NEXT_PUBLIC_API_URL=http://localhost:5001
NEXT_PUBLIC_DEMO=0
```

```bash
npm run dev
```

### 7. Use it

1. Open **http://localhost:3000/register** and create an account (any email format works locally; password at least 8 characters with a letter and a number).
2. Finish the four onboarding steps; the plan is generated and the calendar opens.
3. Press **Start** on a workout, log a few sets, try **Swap** (Quick Pivot) and finish the workout.
4. See the results under **Progress**.

Switch the language with the **TR / EN** toggle, or add `?lang=tr` / `?lang=en` to any address.

### Production build

```bash
# backend
cd backend && npm start                  # same as dev, without file watching

# frontend
cd frontend && npm run build && npm start   # serves on port 3000
```

`NEXT_PUBLIC_*` values are baked in at build time: set them before `npm run build`.

---

## Environment variables

### `backend/.env`

| Name | Required | Example | Meaning |
|---|---|---|---|
| `DATABASE_URL` | yes | `postgres://…` | PostgreSQL connection string |
| `JWT_SECRET` | yes | 64 hex chars | Signs access tokens (30 min) |
| `JWT_REFRESH_SECRET` | yes | 64 hex chars, different | Signs refresh tokens (7 days, HttpOnly cookie) |
| `PORT` | no | `5001` | API port (default 5001) |
| `FRONTEND_URL` | no | `http://localhost:3000` | Allowed CORS origin; must match the address the frontend runs on |
| `OPENAI_API_KEY` | no | `sk-…` | If set, the plan generator and the plateau swap let the model pick among the safe candidates; every pick is still checked. Without it a rule-based picker is used, and everything works the same |
| `OPENAI_MODEL` | no | `gpt-4o-mini` | Model for the above |

### `frontend/.env.local`

| Name | Example | Meaning |
|---|---|---|
| `NEXT_PUBLIC_API_URL` | `http://localhost:5001` | Where the API runs |
| `NEXT_PUBLIC_DEMO` | `1` or `0` | `1` = sample data, no backend needed; `0` = real backend |

---

## Scripts

| Folder | Command | What it does |
|---|---|---|
| backend | `npm run dev` | API with auto-restart |
| backend | `npm start` | API without auto-restart |
| backend | `npm run seed` | Load / update the 55 exercises |
| backend | `npx prisma db push` | Apply `schema.prisma` to the database |
| backend | `npx prisma studio` | Browse the database in the browser |
| frontend | `npm run dev` | Dev server on port 3000 (`npm run dev -- -p 3001` for another port) |
| frontend | `npm run build` / `npm start` | Production build / serve it |
| frontend | `npm run lint` | ESLint |

---

## API overview

All routes start with `/api`. Everything except `auth` and `health` needs `Authorization: Bearer <accessToken>`.
Request and response shapes: [docs/api-contracts.md](docs/api-contracts.md). Postman collection: `backend/postman/`.

| Method | Path | Purpose |
|---|---|---|
| GET | `/health` | Liveness check |
| POST | `/auth/register`, `/auth/login` | Create account / log in (10 tries a minute) |
| POST | `/auth/refresh`, `/auth/logout` | New access token from the cookie / clear it |
| GET | `/users/me` | Profile and active plan |
| PUT | `/users/onboarding` | Save onboarding answers |
| PATCH | `/users/me` | Edit profile (only the fields sent) |
| PUT | `/users/me/password` | Change password (checks the current one) |
| GET | `/users/metrics` | Numbers for the analytics screen |
| GET | `/exercises` | Exercise library |
| GET | `/exercises/last-sets?ids=` | Last logged sets per exercise |
| POST | `/plans/generate` | Build a new 4-week plan |
| GET | `/sessions/calendar?start=&end=` | Workouts in a date range |
| GET | `/sessions/:id` | One workout with its exercises |
| PATCH | `/sessions/:id/reschedule` | Move a workout to another day |
| POST | `/sessions/:id/complete` | Save the logged sets and finish |
| POST | `/sessions/:id/pivot`, `/sessions/:id/pivot/apply` | Quick Pivot: suggest / apply a swap |
| GET | `/history?weeks=` | Recent workouts with their sets |
| GET | `/ai/check` | Run the feedback rules and return the pending suggestions |
| POST | `/ai/proposals/:id/approve`, `/ai/proposals/:id/dismiss` | Apply a suggestion to the upcoming workouts / turn it down |

Validation errors come back as `400 { error, code: "VALIDATION", fields: { field: "CODE" } }`; the frontend translates the codes.

---

## Troubleshooting

| Problem | Fix |
|---|---|
| "Can't reach the server" on log-in | The API is not running or `NEXT_PUBLIC_API_URL` is wrong. Open http://localhost:5001/api/health |
| CORS error in the browser console | `FRONTEND_URL` in `backend/.env` must be exactly the frontend address (port included). Restart the API after changing it |
| You see sample data although the backend runs | `NEXT_PUBLIC_DEMO` is still `1`. Set it to `0` in `frontend/.env.local` and restart `npm run dev` |
| `DATABASE_URL is missing` | `backend/.env` does not exist or is in the wrong folder |
| `prisma dev`: "Port 5001 is not available" | `backend/.env` sets `PORT` and the API already uses it. Rename `.env` for a moment, run `npx prisma dev …`, rename it back |
| The library is empty / plan generation fails | Run `npm run seed` in `backend` |
| "Too many tries" on log-in | The rate limit (10 a minute) was hit. Wait a minute |
| `EADDRINUSE` | Another program uses the port. Stop it, or change `PORT` (and `NEXT_PUBLIC_API_URL`) |
| After pulling, the API complains about a missing column | The schema changed: run `npx prisma db push` and `npx prisma generate` |

---

## Known limitations

- **FR6 only changes upcoming workouts.** An approved suggestion edits scheduled workouts from today on; finished ones are never rewritten. The original Track C code stays in `backend/track-c-reference/` for reference; the running version is `backend/src/services/feedbackEngine.ts` and `adaptationService.ts`.
- **Exercise videos:** `Exercise.videoUrl` is empty in the seed. The library then opens a YouTube search for the exercise; when a YouTube link is stored, the video plays inside the app.
- **55 exercises** are seeded (the report targets 100+).
- **Generating a new plan** keeps the old plan's future workouts in the calendar.
- **Gender** from the onboarding design is not stored (no database column).
- `backend/prisma.config.ts` (Prisma AI-skills setup) shows a TypeScript error with Prisma 7; it does not affect running the app.

---

## Working on the project

- Create a branch from `dev` (`feat/…`, `fix/…`), open a pull request to **`dev`**; `dev` is merged into `main` for releases.
- Pull requests need one approving review and a green CI build.
- Never commit `.env`, `.env.local` or database URLs and secrets.
- After a schema change, mention in the pull request that `npx prisma db push` is needed.
