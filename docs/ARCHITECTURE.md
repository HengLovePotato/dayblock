# Architecture

This document explains how Dayblock is put together and why. It follows the
[C4 model](https://c4model.com/) from the system context down to the API's components, then walks
through the key flows. Decisions with real trade-offs are recorded as ADRs in [adr/](adr/README.md).

## Goals and constraints

- **One honest plan for one person's day.** A day is a list of blocks on a local calendar date;
  two live blocks can never overlap, even under concurrent requests.
- **Plans change.** "Plan my day" and "Running late" must give the same answer in preview and when
  applied, never move fixed commitments, and say clearly what did not fit.
- **Learn from what happened.** Estimates are scaled by how long finished work really took, per
  area, without letting one outlier wreck tomorrow.
- **Time zones are a first-class input.** "Today" and "now" come from the user's IANA zone; block
  times are wall-clock minutes so a 09:00 meeting stays at 09:00 on a daylight-saving change day.
- **Small, boring operations.** Three containers (nginx, Node, PostgreSQL), one command to start,
  no queues or schedulers.

## C4 level 1: system context

```mermaid
flowchart TB
    person["<b>Person</b><br/><i>[Person]</i><br/>Knowledge worker, student or freelancer<br/>who time-blocks their day"]
    dayblock["<b>Dayblock</b><br/><i>[Software system]</i><br/>Plans tasks into free time, reflows<br/>the day, learns real task durations"]
    browser["<b>Web browser</b><br/><i>[External]</i><br/>Desktop or phone"]
    calendar["<b>Calendar app</b><br/><i>[External, not integrated]</i><br/>Meetings are added to Dayblock<br/>by hand as events (v0.1)"]

    person -- "Uses" --> browser
    browser -- "HTTPS (HTML, JSON API)" --> dayblock
    person -. "Reads meetings from" .-> calendar

    classDef personNode fill:#08427b,stroke:#052e56,color:#fff
    classDef systemNode fill:#1168bd,stroke:#0b4884,color:#fff
    classDef externalNode fill:#999,stroke:#6b6b6b,color:#fff
    class person personNode
    class dayblock systemNode
    class browser,calendar externalNode
```

Dayblock has one kind of user. Calendars are not integrated in v0.1: meetings are added by hand as
EVENT blocks (see [Known limitations](#known-limitations)).

## C4 level 2: containers

```mermaid
flowchart TB
    person["<b>Person</b><br/><i>[Person]</i>"]

    subgraph boundary["Dayblock (software system)"]
        direction TB
        web["<b>Web app</b><br/><i>[Container: React 19, Vite 8, TanStack Query,<br/>Tailwind 4, served by nginx]</i><br/>Day timeline, tasks, review,<br/>insights and settings"]
        api["<b>API</b><br/><i>[Container: NestJS 12, Node 22]</i><br/>REST/JSON under /api: auth, validation,<br/>planner, reflow, calibration, reviews"]
        db[("<b>Database</b><br/><i>[Container: PostgreSQL 16 + btree_gist]</i><br/>Users, sessions, areas, tasks, blocks;<br/>no-overlap exclusion constraint")]
    end

    person -- "Uses<br/>HTTPS" --> web
    web -- "fetch /api/*<br/>JSON + httpOnly session cookie<br/>(same origin via nginx proxy)" --> api
    api -- "Prisma 7 Client over<br/>node-postgres (pg adapter)" --> db

    classDef personNode fill:#08427b,stroke:#052e56,color:#fff
    classDef containerNode fill:#438dd5,stroke:#2e6295,color:#fff
    class person personNode
    class web,api,db containerNode
    style boundary fill:#f7fbff,stroke:#1168bd,stroke-dasharray: 5 5
```

| Container | Technology                                                   | Responsibility                                                                                 |
| --------- | ------------------------------------------------------------ | ---------------------------------------------------------------------------------------------- |
| Web app   | React 19, Vite 8, React Router 8, TanStack Query, Tailwind 4 | Screens; server state cached per query key; no business rules beyond input checks              |
| API       | NestJS 12 on Node 22, class-validator, Prisma 7              | Auth, validation, authorisation, planning, reflow, calibration, reviews                        |
| Database  | PostgreSQL 16 with `btree_gist`                              | Durable state and the last line of defence: CHECKs, exclusion constraint, partial unique index |

In production the web container's nginx serves the static build and proxies `/api/*` to the API,
so the browser only ever talks to one origin and the session cookie can be `SameSite=Lax`.

## C4 level 3: API components

```mermaid
flowchart LR
    web["Web app"]

    subgraph api["API container (NestJS)"]
        guard["<b>AuthGuard</b><br/>global; cookie or Bearer token"]
        subgraph controllers["Controllers + DTO validation"]
            authC["AuthController<br/>/auth"]
            areasC["AreasController<br/>/areas"]
            tasksC["TasksController<br/>/tasks"]
            daysC["DaysController<br/>/days/:date"]
            blocksC["BlocksController<br/>/blocks"]
            insightsC["InsightsController<br/>/insights"]
        end
        subgraph services["Services (transactions, locks)"]
            authS["AuthService"]
            areasS["AreasService"]
            tasksS["TasksService"]
            daysS["DaysService<br/>view, plan, reflow, review"]
            blocksS["BlocksService<br/>place, move, timer"]
            workload["WorkloadService<br/>calibration, logged/scheduled"]
            insightsS["InsightsService"]
        end
        subgraph domain["Domain (pure functions, unit-tested)"]
            planner["planner.ts"]
            reflowD["reflow.ts"]
            calib["calibration.ts"]
            status["block-status.ts"]
            review["review.ts"]
            intervals["intervals.ts + time.ts"]
        end
        prisma["PrismaService<br/>+ advisory locks"]
        filter["AllExceptionsFilter<br/>error envelope"]
    end
    db[("PostgreSQL")]

    web --> guard --> controllers
    authC --> authS
    areasC --> areasS
    tasksC --> tasksS
    daysC --> daysS
    blocksC --> blocksS
    insightsC --> insightsS
    tasksS --> workload
    daysS --> workload
    insightsS --> workload
    blocksS --> tasksS
    daysS --> planner
    daysS --> reflowD
    daysS --> review
    workload --> calib
    blocksS --> status
    planner --> intervals
    services --> prisma --> db
```

- **Controllers** own HTTP concerns only: routes, DTO validation (`whitelist` +
  `forbidNonWhitelisted`, so unknown fields are a 422), status codes and OpenAPI metadata.
- **Services** load data, take locks, call the domain and write results in a transaction.
  `WorkloadService` is shared: it computes calibration factors and each task's logged and scheduled
  minutes for the task list, the planner and the review.
- **Domain** (`src/domain`) is plain TypeScript with no NestJS or Prisma imports:
  `planner.ts`, `reflow.ts`, `calibration.ts`, `block-status.ts`, `review.ts`, `intervals.ts` and
  `time.ts`. Every rule is unit-tested without a database ([ADR 0002](adr/0002-pure-domain-planner-and-reflow.md)).
- **AllExceptionsFilter** turns every error into `{ "error": { "code", "message", "details" } }`.
  Domain errors map to 409 (conflict with current state) or 422 (request makes no sense).
- A `CLOCK` provider supplies "now"; tests replace it to pin time.

## Frontend structure

```
apps/web/src
├── api/          client.ts (fetch wrapper, ApiError), hooks.ts (queries + mutations), types.ts
├── components/   Timeline, BlockPanel, BlockForm, PlanDialog, ReflowDialog, ActiveBanner,
│                 TaskForm, WeekChart, Layout, ui.tsx (Modal, Field, Stat, ConfirmButton…)
├── lib/          time.ts (dates, durations, zones), timeline.ts (layout maths), colors.ts, text.ts
├── pages/        DayPage, TasksPage, TaskDetailPage, ReviewPage, InsightsPage, SettingsPage, auth
└── test/         setup, fixtures, renderWithProviders + mockFetch
```

- Routing: `/` and `/day/:date` (timeline), `/tasks`, `/tasks/:id`, `/review/:date?`, `/insights`,
  `/settings`, `/login`, `/register`. `RequireAuth` and `GuestOnly` guard them using the public
  `GET /auth/session`, so a signed-out visit never produces a 401 in the console.
- Every mutation that changes planning invalidates the `day`, `tasks`, `task`, `review`, `week` and
  `calibration` queries, so all screens agree after a change. The day view refetches every minute
  because "now", missed blocks and free gaps move with the clock.
- The timeline is absolutely positioned at 1.15 px per minute over the working window widened to
  whole hours; free gaps of 15 minutes or more are buttons that open "Add a block" with the time
  filled in.

## Key flows

### Sign in

```mermaid
sequenceDiagram
    autonumber
    actor U as Person
    participant W as Web app
    participant A as API (AuthController)
    participant S as AuthService
    participant D as PostgreSQL

    U->>W: Email + password, Sign in
    W->>A: POST /api/auth/login {email, password}
    A->>A: Validate DTO (lower-case email)
    A->>S: login(dto)
    S->>D: SELECT user BY email
    S->>S: bcrypt.compare (dummy hash if unknown)
    alt wrong email or password
        S-->>A: 401 INVALID_CREDENTIALS
        A-->>W: { error }
    else ok
        S->>S: token = 32 random bytes (base64url)
        S->>D: INSERT session (SHA-256(token), expires_at)
        S-->>A: user, token
        A-->>W: 200 user + Set-Cookie dayblock_session (httpOnly, SameSite=Lax)
    end
    Note over W,A: Later requests send the cookie (or Authorization: Bearer)
    W->>A: GET /api/days/2026-12-30
    A->>S: AuthGuard: authenticate(token)
    S->>D: SELECT session BY token hash JOIN user
    S-->>A: AuthUser (id, time zone, planner settings)
    A-->>W: 200 day
```

Sessions are opaque random tokens; only their SHA-256 is stored, so a database leak does not leak
usable sessions ([ADR 0003](adr/0003-opaque-session-cookie.md)). Unknown emails are compared against
a dummy bcrypt hash so both failure paths take about as long.

### Plan my day (core flow)

```mermaid
sequenceDiagram
    autonumber
    actor U as Person
    participant W as Web app
    participant C as DaysController
    participant S as DaysService
    participant K as WorkloadService
    participant P as planner.ts (pure)
    participant D as PostgreSQL

    U->>W: Plan my day
    W->>C: POST /api/days/2026-12-30/plan {apply: false}
    C->>S: plan(user, date, dto)
    S->>S: date ≥ today in user's zone? (else 422 DAY_IN_PAST)
    S->>D: blocks of the day, open tasks
    S->>K: calibrations(user), loads(tasks, today)
    K->>D: DONE tasks with actual minutes, DONE / upcoming blocks
    K-->>S: factor per area, logged + scheduled minutes
    S->>S: need = forecast − logged − scheduled
    S->>P: planDay(candidates, window from now, busy, buffer, chunks)
    P-->>S: proposals + unplaced
    S-->>W: preview
    W-->>U: Proposed blocks, what doesn't fit
    U->>W: Add 4 blocks
    W->>C: POST …/plan {apply: true}
    C->>S: plan(…)
    S->>D: BEGIN, pg_advisory_xact_lock(user, day)
    S->>D: re-read blocks, tasks, loads (same rules)
    S->>P: planDay(…)
    S->>D: INSERT AUTO task blocks
    S->>D: COMMIT (deferred no-overlap constraint checked)
    S-->>W: result + the day's blocks
```

The planner, in order:

1. **Need per task.** `forecast = round5(estimate × factor)`; `need = forecast − logged − scheduled
from today on`. A remainder shorter than the minimum chunk is ignored when blocks are already
   scheduled (they absorb it) and rounded up to one chunk when nothing is; an open task that has
   used up its forecast with nothing scheduled gets one more chunk.
2. **Free gaps.** The working window (from "now" rounded up to 5 minutes, for today) minus every
   non-skipped block, padded by the buffer on both sides but not at the window edges. A running
   block that has overrun counts as busy until now.
3. **Order.** Due within two days first, then priority, then due date, then oldest; ties broken by
   id so the plan is deterministic.
4. **Placement.** Earliest gap first. Long work is split into pieces of at most `maxBlockMinutes`,
   never leaving a piece shorter than `minChunkMinutes` (a short tail is absorbed when it fits).
   With splitting off, a task needs one gap that fits all of it. Whatever is left is reported as
   `NO_ROOM` or `PARTLY_PLACED`.

Preview and apply run the same function on the same inputs; apply re-reads everything inside a
transaction after taking a per-user-per-day advisory lock, so two "Apply" clicks cannot both see
the same free slot.

### Running late (reflow)

```mermaid
sequenceDiagram
    autonumber
    actor U as Person
    participant W as Web app
    participant S as DaysService
    participant R as reflow.ts (pure)
    participant D as PostgreSQL

    U->>W: Running late (11:12)
    W->>S: POST /api/days/today/reflow {apply: false}
    S->>S: from = now rounded up to 5 min (11:15)
    S->>D: today's blocks
    S->>R: reflow(blocks, from, dayEnd, buffer)
    Note right of R: anchors: events, pinned, running (to now), done<br/>movable: planned, unpinned task + break blocks
    R-->>S: moves, bumped, unchanged
    S-->>W: preview
    U->>W: Move blocks
    W->>S: POST …/reflow {apply: true, from: "11:15"}
    S->>D: BEGIN, advisory lock (user, day)
    S->>R: reflow(…) again on fresh data
    S->>D: UPDATE moved blocks' minutes
    S->>D: UPDATE bumped blocks SET status = SKIPPED
    S->>D: COMMIT (exclusion constraint deferred to here)
    S-->>W: result + blocks
```

Anchors never move: events, pinned blocks, the running block (stretched to "now" if it is
overrunning) and finished blocks. Movable blocks (planned, unpinned task and break blocks) are taken
in their original order: a block stays put if it starts at or after the cursor and clashes with
nothing, otherwise it moves to the earliest slot after the cursor that keeps the buffer clear of
every anchor. A block that would end after the working day (or after its own original end, if
later) is **bumped**: applying marks it SKIPPED, which frees its task's minutes for the next plan.
The `blocks_no_overlap` constraint is `DEFERRABLE INITIALLY DEFERRED`, so blocks can pass through
each other mid-transaction and are checked once at commit.

### Block state machine

```mermaid
stateDiagram-v2
    direction LR
    [*] --> PLANNED: create (MANUAL)<br/>or Plan my day (AUTO)
    PLANNED --> ACTIVE: start (today, task open,<br/>no other running block)
    ACTIVE --> DONE: finish (minutes from timer<br/>or given, taskDone?)
    PLANNED --> DONE: finish (log afterwards,<br/>not for future days)
    ACTIVE --> PLANNED: stop (timer cancelled)
    DONE --> PLANNED: reopen (task open,<br/>logged time removed)
    PLANNED --> SKIPPED: skip, or bumped by reflow
    SKIPPED --> PLANNED: restore (slot still free)
    PLANNED --> [*]: delete
    SKIPPED --> [*]: delete

    note right of PLANNED
        Shown as MISSED when a task block's
        end has passed (derived, never stored).
        EVENT and BREAK blocks only ever
        use PLANNED and SKIPPED.
    end note
```

`block-status.ts` is the single source of allowed transitions; the API returns each block's
currently allowed `actions`, and the web app only shows those buttons. Extra rules enforced by
`BlocksService`: only today's blocks can be started, future blocks cannot be finished, only one
block per user may run (advisory lock + partial unique index), and finished blocks cannot be moved
or deleted without reopening them first.

### Estimate calibration

Each task closed as DONE with logged time is one sample, `actual ÷ estimate`. A factor is the
median of the newest 10 samples, clamped to 0.5–3 and rounded to two decimals. With fewer than 3
samples the factor is 1 and marked not confident. The planner uses the area's own factor once it
is confident, otherwise the overall factor once that is confident, otherwise 1; the API reports
which (`AREA`, `OVERALL`, `DEFAULT`).

## Data flow

```mermaid
flowchart LR
    person["Person planning their day"]
    system(("0<br/>Dayblock"))
    calendar["Their calendar app<br/>(outside the system)"]

    person -- "account, settings, areas,<br/>tasks with estimates, events and breaks,<br/>plan / reflow / start / finish / skip" --> system
    system -- "day timeline, free time, proposed plan,<br/>moved and bumped blocks, reviews,<br/>calibrated estimates, weekly focus" --> person
    calendar -. "meetings copied in<br/>by hand as events" .-> person
```

```mermaid
flowchart LR
    person["Person"]

    p1(("1.0<br/>Authenticate"))
    p2(("2.0<br/>Manage areas<br/>and tasks"))
    p3(("3.0<br/>Place and run<br/>blocks"))
    p4(("4.0<br/>Plan my day"))
    p5(("5.0<br/>Reflow<br/>(running late)"))
    p6(("6.0<br/>Calibrate<br/>estimates"))
    p7(("7.0<br/>Review and<br/>insights"))

    d1[("D1 users + sessions")]
    d2[("D2 areas + tasks")]
    d3[("D3 blocks")]

    person -- "email, password, settings" --> p1
    p1 -- "session cookie" --> person
    p1 <--> d1

    person -- "areas, tasks, estimates" --> p2
    p2 <--> d2

    person -- "new / moved blocks,<br/>start, finish, skip" --> p3
    p3 <--> d3
    p3 -- "task done" --> d2

    person -- "date, apply?" --> p4
    d1 -- "working window, buffer,<br/>chunk sizes, time zone" --> p4
    d2 -- "open tasks" --> p4
    d3 -- "busy time, logged and<br/>scheduled minutes" --> p4
    p6 -- "factor per area" --> p4
    p4 -- "AUTO task blocks" --> d3
    p4 -- "proposals, what does not fit" --> person

    person -- "running late" --> p5
    d3 -- "today's<br/>blocks" --> p5
    p5 -- "moved / skipped blocks" --> d3
    p5 -- "moves, bumped" --> person

    d2 -- "finished tasks" --> p6
    d3 -- "actual minutes" --> p6

    d3 --> p7
    d2 --> p7
    p6 --> p7
    p7 -- "follow-through, estimates,<br/>carry-over, weekly focus" --> person
```

Nothing derived is stored: missed status, free gaps, logged and scheduled minutes, needs, factors,
reviews and weekly totals are computed from `tasks` and `blocks` on every request. That keeps
corrections (reopening a block, editing an estimate) consistent everywhere without back-filling.

## Cross-cutting concerns

| Concern        | Approach                                                                                                                                                |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Authentication | Opaque session token in an httpOnly, `SameSite=Lax` cookie (or `Authorization: Bearer`); global `AuthGuard`, `@Public()` opt-out                        |
| Authorisation  | Every query is scoped by `user_id`; other users' ids and malformed ids return 404                                                                       |
| Validation     | DTOs with class-validator; cross-field rules in services; CHECK constraints in SQL                                                                      |
| Concurrency    | Advisory transaction locks per user-day (plan, reflow, place) and per user (timer); deferred exclusion constraint and partial unique index as backstops |
| Errors         | One envelope; domain codes such as `OVERLAP`, `ALREADY_ACTIVE`, `DAY_IN_PAST`, `TASK_HAS_HISTORY`                                                       |
| Time           | `CLOCK` provider; Luxon for zone maths; dates as `YYYY-MM-DD`, times as `HH:MM`                                                                         |
| Security       | helmet headers, nginx CSP, bcrypt, rate-limited login/register, no secrets in the repo                                                                  |
| Observability  | `GET /api/health` checks the database; Nest logger for 5xx errors                                                                                       |

## Deployment

```mermaid
flowchart LR
    subgraph client["Client device"]
        browser["Browser<br/>(desktop or phone)"]
    end

    subgraph host["Docker host: docker compose"]
        direction LR
        nginx["<b>web</b> · nginx:1.29-alpine<br/>:80 static Vite build<br/>/api reverse proxy<br/>security headers + CSP"]
        api["<b>api</b> · node:22-alpine (user node)<br/>entrypoint: migrate →<br/>seed if SEED_DEMO →<br/>node dist/main.js :3000"]
        pg[("<b>db</b> · postgres:16-alpine<br/>:5432, volume db-data")]
    end

    browser -- "HTTP :8080<br/>(HTTPS via a TLS proxy<br/>in production)" --> nginx
    nginx -- "/api/* → api:3000" --> api
    api -- "TCP 5432" --> pg
```

The API image's entrypoint applies pending SQL migrations with a small runner (compatible with
Prisma's `_prisma_migrations` table), optionally re-seeds the demo accounts, then starts Node as the
unprivileged `node` user. Put a TLS-terminating proxy in front and set `COOKIE_SECURE=true`.

## Known limitations

- **No calendar sync.** Meetings are typed in as events. A read-only iCal import is on the
  [roadmap](../README.md#roadmap).
- **Wall-clock minutes.** On a daylight-saving change day an hour may not exist or may repeat; blocks
  keep their wall-clock times and durations are computed from minutes, not instants.
- **One day at a time.** "Plan my day" plans one date; it does not spread a week of work across days.
- **No drag and drop.** Blocks are moved with "Edit times"; the timeline is not yet draggable.
- **Single user per account.** No sharing or team calendars.
- **Docker images were not built in the environment this release was made in** (no registry
  access); the CI workflow builds both images on every push.
