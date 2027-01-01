<div align="center">

<img src="apps/web/public/favicon.svg" alt="" width="72" height="72" />

# Dayblock

**A time-blocking day planner that fits your tasks around your meetings, reflows the rest of the
day when you run late, and learns how long your work really takes.**

[![CI](https://github.com/HengLovePotato/dayblock/actions/workflows/ci.yml/badge.svg)](https://github.com/HengLovePotato/dayblock/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
![TypeScript](https://img.shields.io/badge/TypeScript-6-3178c6?logo=typescript&logoColor=white)
![NestJS](https://img.shields.io/badge/NestJS-12-e0234e?logo=nestjs&logoColor=white)
![React](https://img.shields.io/badge/React-19-61dafb?logo=react&logoColor=black)
![Prisma](https://img.shields.io/badge/Prisma-7-2d3748?logo=prisma&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169e1?logo=postgresql&logoColor=white)

</div>

![Dayblock's day view at 11:12: a timeline with a stand-up, a running block with a live timer banner, lunch, a 1:1 and planned task blocks coloured by area, with the selected block's actions and a "Needs time" list on the right](docs/screenshots/day-planned.png)

## Why

Time-blocking works until the day doesn't go to plan. A to-do list doesn't tell you whether your
tasks fit between today's meetings; a calendar doesn't move the rest of your afternoon when the
morning overruns; and almost everyone underestimates some kinds of work. Dayblock keeps one honest
plan for the day:

- you list tasks with a rough estimate, and put fixed things (meetings, school run) on the day;
- **Plan my day** fills the free time with the right tasks, in sensible pieces;
- **Running late** pushes unfinished work forward without touching your meetings, and tells you what
  no longer fits;
- the timer records how long things actually took, and Dayblock scales future estimates by what it
  learns, area by area.

## Features

- **Day timeline** for any date: task, event and break blocks coloured by area, a "now" line, free
  gaps you can click to fill, missed blocks flagged, skipped blocks listed, day totals.
- **Plan my day**: due-soon tasks first, then priority; long tasks split into blocks between your
  shortest and longest block length; a buffer around everything; today planned from now. Preview
  first, then apply. What doesn't fit is listed with the reason.
- **Running late**: reflows from now (rounded to 5 minutes), keeping the order, never moving events,
  pinned blocks, the running block or finished work. Blocks that would spill past your working day
  are skipped so the next plan picks their tasks up again.
- **Timer**: start a block, see it running in a banner, finish with the minutes worked and optionally
  finish the task. Log blocks afterwards, stop, reopen, skip and restore. One running block at a
  time.
- **Estimate calibration**: each finished task's actual ÷ estimate; an area's factor is the median of
  its last 10 (clamped 0.5–3×) once there are 3. Tasks show "your estimate → what to expect".
- **Review** any day: follow-through, where the time went, how estimates compared, and the work that
  carries over, with one click to plan it tomorrow. A weekly focus chart compares with last week.
- **Areas** (Deep work, Admin, …) with colours and archive; **settings** for time zone, working hours,
  buffer and block lengths.
- **Safe under concurrency**: per-day advisory locks and a deferred PostgreSQL exclusion constraint
  make double-booking impossible, even with two tabs clicking "Apply".

## Screenshots

| Plan my day                                                                                                                        | Running late                                                                                                            |
| ---------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| ![Plan preview listing proposed blocks with times, areas and minutes, and tasks that do not fit](docs/screenshots/plan-my-day.png) | ![Reflow preview: three blocks with their old start crossed out and their new times](docs/screenshots/running-late.png) |

| Tasks                                                                                                       | Insights                                                                                                     |
| ----------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| ![Task list with areas, due dates, estimate → expected time and needed minutes](docs/screenshots/tasks.png) | ![Calibration overall and per area with factor bars and a weekly focus chart](docs/screenshots/insights.png) |

| Review                                                                                                           | Phone                                                                                                                                       |
| ---------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| ![Review of yesterday: follow-through, time by area, carry-over and the week chart](docs/screenshots/review.png) | <img src="docs/screenshots/mobile-day.png" alt="The day view on a phone with the running-block banner and bottom navigation" width="300" /> |

More: [day view with a selected block](docs/screenshots/day.png),
[task detail](docs/screenshots/task-detail.png), [settings](docs/screenshots/settings.png),
[sign in](docs/screenshots/sign-in.png).

## Tech stack

| Layer    | Technology                                                                                              |
| -------- | ------------------------------------------------------------------------------------------------------- |
| Web      | React 19, TypeScript 6, Vite 8, React Router 8, TanStack Query 5, Tailwind CSS 4                        |
| API      | NestJS 12 (Express), class-validator, @nestjs/swagger (OpenAPI), helmet, throttler, Luxon               |
| Database | PostgreSQL 16 (`btree_gist`), Prisma 7 Client with the `pg` driver adapter, hand-written SQL migrations |
| Tests    | Vitest 5 (+ SWC for decorators), Supertest, Testing Library, jsdom, Playwright                          |
| Tooling  | npm workspaces, ESLint 10, Prettier, GitHub Actions, Dependabot, Docker Compose, nginx                  |

## Architecture

```mermaid
flowchart LR
    browser["Browser<br/>React SPA"] -- "/api/* JSON<br/>session cookie" --> nginx["nginx<br/>static files + proxy"]
    nginx --> api["NestJS API<br/>controllers → services → pure domain"]
    api -- "Prisma 7 + pg" --> db[("PostgreSQL 16<br/>no-overlap exclusion constraint")]
```

The API keeps HTTP, persistence and rules apart: controllers validate DTOs, services load data and
take locks, and the planner, reflow, calibration and block state machine are pure functions in
`apps/api/src/domain`, unit-tested without a database. Nothing derived is stored; missed blocks,
needs and factors are computed on read. Details: [ARCHITECTURE.md](docs/ARCHITECTURE.md),
[DATABASE.md](docs/DATABASE.md), [ADRs](docs/adr/README.md).

## Quick start

### With Docker (one command)

```bash
git clone https://github.com/HengLovePotato/dayblock.git
cd dayblock
docker compose up --build
```

Open <http://localhost:8080> and sign in with a [demo account](#demo-accounts). The API container
applies migrations and seeds the demo data on start (set `SEED_DEMO=false` in `.env` to skip it).

### Locally

Requires Node 22.12+ and PostgreSQL 16.

```bash
createuser -P dayblock                       # password: dayblock
createdb -O dayblock dayblock && createdb -O dayblock dayblock_test
cp apps/api/.env.example apps/api/.env
npm install                                  # also generates the Prisma Client
npm run db:migrate && npm run db:seed
npm run dev                                  # API http://localhost:3000, web http://localhost:5173
```

If `binaries.prisma.sh` is blocked on your network, see the
[how-to](docs/HOW-TO.md#run-dayblock-locally-without-docker).

## Demo accounts

| Email               | Password        | What's there                                                                                                                                                                       |
| ------------------- | --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `maya@dayblock.app` | `dayblock-demo` | Kuala Lumpur time. Two weeks of history in five areas (deep work runs ~1.4× long, admin a bit short), today's meetings and morning plan with the afternoon free, tomorrow's events |
| `sam@dayblock.app`  | `dayblock-demo` | London time. A new user: two areas, four tasks, one lecture, no history yet                                                                                                        |

The seed replaces only these two accounts and dates everything relative to "today".

## Configuration

API (`apps/api/.env`, see [.env.example](apps/api/.env.example)):

| Variable            | Default      | Description                                              |
| ------------------- | ------------ | -------------------------------------------------------- |
| `DATABASE_URL`      | (required)   | PostgreSQL connection string                             |
| `TEST_DATABASE_URL` | (tests only) | Separate database the integration tests wipe and rebuild |
| `PORT`              | `3000`       | API port                                                 |
| `CORS_ORIGINS`      | empty        | Comma-separated origins allowed to call the API directly |
| `COOKIE_SECURE`     | `false`      | `true` behind HTTPS                                      |
| `SESSION_TTL_DAYS`  | `30`         | Session lifetime                                         |
| `BCRYPT_ROUNDS`     | `12`         | Password hashing cost (tests use 4)                      |
| `AUTH_RATE_LIMIT`   | `10`         | Login/register requests per minute per IP                |

Web (`apps/web/.env.local`): `API_URL` (default `http://localhost:3000`) for the dev and preview
proxies. Docker Compose (`.env`): `SEED_DEMO` (default `true`), `WEB_PORT` (default `8080`).

## Scripts

| Command                  | What it does                                                      |
| ------------------------ | ----------------------------------------------------------------- |
| `npm run dev`            | API (watch) and web dev server together                           |
| `npm run build`          | Build the API and the web app                                     |
| `npm test`               | API unit + integration tests and web component tests              |
| `npm run test:e2e`       | Playwright journeys on desktop and phone (needs a build and seed) |
| `npm run lint`           | ESLint across the repo                                            |
| `npm run format`         | Prettier write (`format:check` to verify)                         |
| `npm run typecheck`      | TypeScript in both apps                                           |
| `npm run db:migrate`     | Apply pending SQL migrations (`db:reset` drops and rebuilds)      |
| `npm run db:seed`        | Recreate the demo accounts                                        |
| `npm run openapi:export` | Write `docs/openapi.yaml` from the API code                       |

## Project structure

```
dayblock/
├── apps/
│   ├── api/                       NestJS API
│   │   ├── prisma/                schema.prisma + hand-written SQL migrations
│   │   ├── src/
│   │   │   ├── domain/            planner, reflow, calibration, block states, review (pure + specs)
│   │   │   ├── auth/ areas/ tasks/ days/ insights/   modules: controllers, DTOs, services
│   │   │   ├── common/ clock/ config/ prisma/        error envelope, locks, clock, config
│   │   │   └── database/          migration runner and seed
│   │   └── test/                  integration tests against PostgreSQL
│   └── web/                       React app (api/, components/, lib/, pages/, test/)
├── e2e/                           Playwright journeys
├── docs/                          architecture, database, API, ADRs, diagrams, screenshots
├── docker-compose.yml
└── .github/                       CI, Dependabot, issue and PR templates
```

## Testing

| Suite                | Where                          | Count | Notes                                                                                                                               |
| -------------------- | ------------------------------ | ----- | ----------------------------------------------------------------------------------------------------------------------------------- |
| API unit             | `apps/api/src/**/*.spec.ts`    | 64    | Planner, reflow, calibration, state machine, review, time, intervals                                                                |
| API integration      | `apps/api/test/*.int.test.ts`  | 68    | Real PostgreSQL, pinned clock; includes 8 simultaneous bookings, racing plan applies and timer starts, constraints and schema drift |
| Web unit + component | `apps/web/src/**/*.test.ts(x)` | 38    | Helpers, timeline, block panel, dialogs, forms, pages                                                                               |
| End-to-end           | `e2e/*.spec.ts`                | 2 × 2 | New-user journey and demo tour, desktop and Pixel 7, fails on console errors                                                        |

All suites pass locally and in CI. The Docker images could not be built in the environment this
release was prepared in (no access to Docker Hub); the CI workflow builds both images.

## Deployment

Build `apps/api/Dockerfile` and `apps/web/Dockerfile` from the repository root and run them with
PostgreSQL 16 as in [docker-compose.yml](docker-compose.yml). Terminate TLS in front of the web
container, set `COOKIE_SECURE=true`, use a strong database password and `SEED_DEMO=false`. See
[SECURITY.md](SECURITY.md#deployment-checklist).

## Roadmap

- Read-only calendar import (iCal URL) so meetings appear as events automatically.
- Drag and drop on the timeline to move and resize blocks.
- Plan a whole week, spreading work across days before due dates.
- Recurring blocks (daily stand-up, weekly review).
- Optional reminders when a block is about to start.

## Contributing

Contributions are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) for setup, checks and
conventions, and follow the [Code of Conduct](CODE_OF_CONDUCT.md). Report security issues privately
as described in [SECURITY.md](SECURITY.md). To publish your own copy, see [PUSHING.md](PUSHING.md).

## License

[MIT](LICENSE)
