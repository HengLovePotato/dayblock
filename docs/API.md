# API reference

The API is REST/JSON under `/api`. The full, machine-readable contract is
[openapi.yaml](openapi.yaml), exported from the code with `npm run openapi:export` (CI fails if it
is out of date). A running API also serves Swagger UI at `/api/docs`.

## Conventions

- **Auth.** `POST /api/auth/login` or `/register` sets an httpOnly `dayblock_session` cookie and
  also returns the token for API clients, which send `Authorization: Bearer <token>`. Every route
  except health, login, register and session requires it.
- **Dates and times.** Days are local calendar dates `YYYY-MM-DD` in the user's time zone; times
  are `HH:MM` (`24:00` allowed as an end). Instants (`startedAt`, `closedAt`) are ISO 8601 UTC.
- **Errors.** Always `{ "error": { "code": "…", "message": "…", "details": { … } } }`.

| Status | Codes (examples)                                                                                                                                                        |
| ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 401    | `UNAUTHENTICATED`, `INVALID_CREDENTIALS`                                                                                                                                |
| 404    | `NOT_FOUND` (also for other users' ids and malformed ids)                                                                                                               |
| 409    | `OVERLAP`, `ALREADY_ACTIVE`, `INVALID_TRANSITION`, `NOT_TODAY`, `TASK_CLOSED`, `TASK_HAS_HISTORY`, `TASK_HAS_ACTIVE_BLOCK`, `AREA_ARCHIVED`, `EMAIL_TAKEN`, `DUPLICATE` |
| 422    | `VALIDATION_FAILED` (with `details.fields[]`), `INVALID_DATE`, `INVALID_TIME`, `INVALID_TIME_RANGE`, `DAY_IN_PAST`, `FROM_REQUIRED`, `INVALID_SETTINGS`                 |
| 429    | `RATE_LIMITED` (login and register)                                                                                                                                     |

## Endpoints

### Auth and health

| Method | Path                 | Description                                                                                  |
| ------ | -------------------- | -------------------------------------------------------------------------------------------- |
| GET    | `/api/health`        | Liveness and database check                                                                  |
| POST   | `/api/auth/register` | Create an account (email, password, displayName, timezone)                                   |
| POST   | `/api/auth/login`    | Sign in                                                                                      |
| POST   | `/api/auth/logout`   | End the session                                                                              |
| GET    | `/api/auth/session`  | `{ user }` or `{ user: null }`, never 401                                                    |
| GET    | `/api/auth/me`       | Profile and planner settings                                                                 |
| PATCH  | `/api/auth/me`       | Name, time zone, `dayStart`, `dayEnd`, `bufferMinutes`, `minChunkMinutes`, `maxBlockMinutes` |

### Areas and tasks

| Method | Path                      | Description                                                                                                                        |
| ------ | ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| GET    | `/api/areas`              | Areas with open task counts (`?includeArchived=true`)                                                                              |
| POST   | `/api/areas`              | Create (`name`, `color`)                                                                                                           |
| PATCH  | `/api/areas/:id`          | Rename, recolour, `archived: true/false`                                                                                           |
| DELETE | `/api/areas/:id`          | Delete; tasks keep existing without an area                                                                                        |
| GET    | `/api/tasks`              | `?status=OPEN\|DONE\|DROPPED\|ALL&areaId=&q=&limit=`; each with logged, scheduled, forecast and needed minutes and the factor used |
| POST   | `/api/tasks`              | Create (`title`, `estimateMinutes`, `priority`, `dueDate`, `areaId`, `notes`)                                                      |
| GET    | `/api/tasks/:id`          | Task with all its blocks                                                                                                           |
| PATCH  | `/api/tasks/:id`          | Update; `null` clears `dueDate` / `areaId`                                                                                         |
| DELETE | `/api/tasks/:id`          | Only without logged time (else 409 `TASK_HAS_HISTORY`)                                                                             |
| POST   | `/api/tasks/:id/complete` | DONE; planned blocks from today on are removed                                                                                     |
| POST   | `/api/tasks/:id/drop`     | DROPPED; same clean-up                                                                                                             |
| POST   | `/api/tasks/:id/reopen`   | Back to OPEN                                                                                                                       |

### Days and blocks

| Method | Path                      | Description                                                                             |
| ------ | ------------------------- | --------------------------------------------------------------------------------------- |
| GET    | `/api/days/:date`         | Blocks (with `displayStatus` and allowed `actions`), free gaps, totals, `now` for today |
| POST   | `/api/days/:date/plan`    | "Plan my day": `{ apply?, taskIds?, allowSplit? }` → proposals and what does not fit    |
| POST   | `/api/days/:date/reflow`  | "Running late": `{ apply?, from? }` → moves and bumped blocks                           |
| GET    | `/api/days/:date/review`  | Follow-through, time by area, estimate accuracy, carry-over                             |
| POST   | `/api/blocks`             | Place a TASK (`taskId`), EVENT or BREAK (`title`) block                                 |
| PATCH  | `/api/blocks/:id`         | Move, resize, rename (events and breaks) or pin                                         |
| DELETE | `/api/blocks/:id`         | Planned or skipped blocks only                                                          |
| POST   | `/api/blocks/:id/start`   | Start the timer (today only, one running block)                                         |
| POST   | `/api/blocks/:id/finish`  | `{ actualMinutes?, taskDone? }`                                                         |
| POST   | `/api/blocks/:id/stop`    | Cancel the timer                                                                        |
| POST   | `/api/blocks/:id/reopen`  | Undo a finish                                                                           |
| POST   | `/api/blocks/:id/skip`    | Skip                                                                                    |
| POST   | `/api/blocks/:id/restore` | Restore a skipped block if its time is still free                                       |

### Insights

| Method | Path                        | Description                                                                                                |
| ------ | --------------------------- | ---------------------------------------------------------------------------------------------------------- |
| GET    | `/api/insights/calibration` | Overall and per-area factors with recent samples                                                           |
| GET    | `/api/insights/week`        | `?date=` any day of the week: planned and logged focus per day by area, tasks completed, last week's total |

## Example session with curl

```bash
API=http://localhost:3000/api
TOKEN=$(curl -s -X POST $API/auth/login -H 'content-type: application/json' \
  -d '{"email":"maya@dayblock.app","password":"dayblock-demo"}' | jq -r .token)
AUTH="Authorization: Bearer $TOKEN"
TODAY=$(TZ=Asia/Kuala_Lumpur date +%F)

# Today's plan and free time
curl -s -H "$AUTH" $API/days/$TODAY | jq '.summary, .freeGaps'

# Preview "Plan my day", then apply it
curl -s -X POST -H "$AUTH" -H 'content-type: application/json' -d '{}' $API/days/$TODAY/plan | jq '.proposals'
curl -s -X POST -H "$AUTH" -H 'content-type: application/json' -d '{"apply":true}' $API/days/$TODAY/plan | jq '.proposals | length'

# Running late: preview what would move
curl -s -X POST -H "$AUTH" -H 'content-type: application/json' -d '{}' $API/days/$TODAY/reflow | jq '.moves, .bumped'
```
