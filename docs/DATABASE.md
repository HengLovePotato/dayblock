# Database

PostgreSQL 16. `apps/api/prisma/schema.prisma` types the Prisma Client; the SQL in
`apps/api/prisma/migrations` builds the database and adds what Prisma's schema language cannot
express. `test/schema.int.test.ts` fails if the two drift apart
([ADR 0004](adr/0004-no-overlap-in-the-database.md)).

## Entity-relationship diagram

```mermaid
erDiagram
    USERS ||--o{ SESSIONS : "signs in with"
    USERS ||--o{ AREAS : owns
    USERS ||--o{ TASKS : owns
    USERS ||--o{ BLOCKS : plans
    AREAS |o--o{ TASKS : "groups (SET NULL on delete)"
    TASKS |o--o{ BLOCKS : "is worked on in (TASK blocks only)"

    USERS {
        uuid id PK
        text email UK "lower-case"
        text password_hash "bcrypt"
        text display_name
        text timezone "IANA zone"
        int day_start_minute "540 = 09:00"
        int day_end_minute "at least 60 after start"
        int buffer_minutes "0-30"
        int min_chunk_minutes "10-120"
        int max_block_minutes "30-240, >= min chunk"
    }
    SESSIONS {
        uuid id PK
        uuid user_id FK
        text token_hash UK "SHA-256 of the token"
        timestamptz expires_at
        timestamptz last_used_at
    }
    AREAS {
        uuid id PK
        uuid user_id FK
        text name "unique per user, any case"
        text color "palette key"
        timestamptz archived_at "null = active"
    }
    TASKS {
        uuid id PK
        uuid user_id FK
        uuid area_id FK "nullable"
        text title
        text notes
        int estimate_minutes "5-600"
        task_priority priority "HIGH, NORMAL, LOW"
        date due_date "nullable"
        task_status status "OPEN, DONE, DROPPED"
        timestamptz closed_at "set iff not OPEN"
    }
    BLOCKS {
        uuid id PK
        uuid user_id FK
        date day "local calendar date"
        int start_minute "0-1435"
        int end_minute "start+5 to 1440"
        block_kind kind "TASK, EVENT, BREAK"
        uuid task_id FK "TASK blocks only"
        text title "EVENT and BREAK only"
        bool pinned
        block_status status "PLANNED, ACTIVE, DONE, SKIPPED"
        block_source source "MANUAL, AUTO"
        timestamptz started_at
        int actual_minutes "set iff DONE"
    }
```

## Tables

### `users`

| Column              | Type        | Notes                                                            |
| ------------------- | ----------- | ---------------------------------------------------------------- |
| `id`                | uuid PK     |                                                                  |
| `email`             | text unique | Stored lower-case (CHECK)                                        |
| `password_hash`     | text        | bcrypt                                                           |
| `display_name`      | text        | 1–60 characters                                                  |
| `timezone`          | text        | IANA zone, validated by the API; default `UTC`                   |
| `day_start_minute`  | int         | Working window start, minutes after local midnight (default 540) |
| `day_end_minute`    | int         | Working window end (default 1050); at least 60 after the start   |
| `buffer_minutes`    | int         | 0–30, gap the planner keeps between blocks (default 5)           |
| `min_chunk_minutes` | int         | 10–120, shortest task block the planner creates (default 25)     |
| `max_block_minutes` | int         | 30–240 and ≥ min chunk, longest planned block (default 90)       |

### `sessions`

Opaque session tokens. Only `token_hash` (SHA-256) is stored; `expires_at` and `last_used_at`
(touched at most hourly). Deleted with the user.

### `areas`

A user's life areas or projects. `name` is unique per user ignoring case (functional unique index
on `lower(name)`); `color` must be one of the eight palette keys (CHECK); `archived_at` hides an area
from pickers without losing its history. Deleting an area sets its tasks' `area_id` to NULL.

### `tasks`

| Column             | Type          | Notes                                         |
| ------------------ | ------------- | --------------------------------------------- |
| `area_id`          | uuid FK null  | `ON DELETE SET NULL`                          |
| `title`            | text          | 1–120 characters after trimming               |
| `notes`            | text          | ≤ 2000 characters                             |
| `estimate_minutes` | int           | 5–600                                         |
| `priority`         | task_priority | `HIGH`, `NORMAL`, `LOW`                       |
| `due_date`         | date null     | Local calendar date                           |
| `status`           | task_status   | `OPEN`, `DONE`, `DROPPED`                     |
| `closed_at`        | timestamptz   | Set exactly when status is not `OPEN` (CHECK) |

### `blocks`

| Column           | Type         | Notes                                                                  |
| ---------------- | ------------ | ---------------------------------------------------------------------- |
| `day`            | date         | Local calendar date of the plan                                        |
| `start_minute`   | int          | Wall-clock minutes after local midnight                                |
| `end_minute`     | int          | ≤ 1440 and at least 5 after the start                                  |
| `kind`           | block_kind   | `TASK`, `EVENT`, `BREAK`                                               |
| `task_id`        | uuid FK null | Required for TASK, forbidden otherwise; `ON DELETE CASCADE`            |
| `title`          | text null    | Required for EVENT and BREAK                                           |
| `pinned`         | bool         | Reflow never moves pinned blocks (events are always treated as pinned) |
| `status`         | block_status | `PLANNED`, `ACTIVE`, `DONE`, `SKIPPED`                                 |
| `source`         | block_source | `MANUAL` or `AUTO` (placed by "Plan my day")                           |
| `started_at`     | timestamptz  | Required while ACTIVE                                                  |
| `finished_at`    | timestamptz  |                                                                        |
| `actual_minutes` | int null     | 1–1440, set exactly when DONE                                          |

## Constraints that back up business rules

| Constraint                                                        | Rule                                                                                                                                         |
| ----------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `blocks_no_overlap`                                               | `EXCLUDE USING gist (user_id =, day =, int4range(start_minute, end_minute) &&) WHERE status <> 'SKIPPED'`, **deferrable initially deferred** |
| `blocks_one_active_per_user`                                      | Partial unique index on `user_id WHERE status = 'ACTIVE'`                                                                                    |
| `blocks_minutes_range`                                            | `0 ≤ start`, `end ≤ 1440`, `end − start ≥ 5`                                                                                                 |
| `blocks_kind_fields`                                              | TASK ⇔ `task_id` set; EVENT/BREAK need a title                                                                                               |
| `blocks_kind_status`                                              | EVENT and BREAK can only be PLANNED or SKIPPED                                                                                               |
| `blocks_active_has_start`                                         | ACTIVE ⇒ `started_at` set                                                                                                                    |
| `blocks_done_has_actual`                                          | DONE ⇔ `actual_minutes` set, 1–1440                                                                                                          |
| `tasks_estimate_range`                                            | 5–600 minutes                                                                                                                                |
| `tasks_closed_at_matches_status`                                  | `closed_at` set exactly when the task is closed                                                                                              |
| `users_workday_window`, `users_chunk_range`, `users_buffer_range` | Planner settings stay in their documented ranges                                                                                             |
| `areas_color_palette`                                             | Colour is one of the palette keys                                                                                                            |

The services check the same rules first so users get a helpful message (for example `OVERLAP`
naming the block in the way); the constraints guarantee them even under races or bugs.

## Indexes

| Index                          | Used by                                |
| ------------------------------ | -------------------------------------- |
| `blocks_user_id_day_idx`       | Day view, plan and reflow              |
| `blocks_task_id_idx`           | Task detail, logged/scheduled minutes  |
| `blocks_no_overlap` (GiST)     | Overlap checks                         |
| `tasks_user_id_status_idx`     | Task lists and planning candidates     |
| `tasks_area_id_idx`            | Area task counts, `SET NULL` on delete |
| `areas_user_id_lower_name_key` | Case-insensitive unique names          |
| `sessions_token_hash_key`      | Authentication                         |

## Migrations

- Hand-written SQL in Prisma's folder format: `prisma/migrations/<timestamp>_<name>/migration.sql`.
- `npm run db:migrate` runs `src/database/migrate.ts`: each pending migration in name order inside
  its own transaction, recorded in `_prisma_migrations` with Prisma's SHA-256 checksum (so
  `prisma migrate deploy` would agree). A changed, already-applied migration is refused.
- `npm run db:reset` drops the `public` schema first (development and tests only).
- The first migration enables the `btree_gist` extension, a trusted extension the database owner
  can create without superuser rights.
- To change the schema: edit `schema.prisma`, add a new migration folder with the SQL, run
  `npm run db:migrate` and `npm test` (the drift test compares both).

## Seed data

`npm run db:seed` replaces only the two demo accounts (see the [README](../README.md#demo-accounts)).
All dates are relative to "today" in each account's time zone, so the demo always has history,
today's plan and tomorrow's events.
