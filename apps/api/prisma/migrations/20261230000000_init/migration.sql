-- Dayblock initial schema.
-- Hand-written to match prisma/schema.prisma, plus CHECK constraints, a deferrable exclusion
-- constraint and partial/functional indexes that Prisma's schema language cannot express.
-- test/schema.int.test.ts fails if the two drift apart.

-- btree_gist lets one GiST index mix equality (user, day) with range overlap (minutes).
CREATE EXTENSION IF NOT EXISTS btree_gist;

CREATE TYPE "task_priority" AS ENUM ('HIGH', 'NORMAL', 'LOW');
CREATE TYPE "task_status" AS ENUM ('OPEN', 'DONE', 'DROPPED');
CREATE TYPE "block_kind" AS ENUM ('TASK', 'EVENT', 'BREAK');
CREATE TYPE "block_status" AS ENUM ('PLANNED', 'ACTIVE', 'DONE', 'SKIPPED');
CREATE TYPE "block_source" AS ENUM ('MANUAL', 'AUTO');

CREATE TABLE "users" (
    "id"                UUID           NOT NULL,
    "email"             TEXT           NOT NULL,
    "password_hash"     TEXT           NOT NULL,
    "display_name"      TEXT           NOT NULL,
    "timezone"          TEXT           NOT NULL DEFAULT 'UTC',
    "day_start_minute"  INTEGER        NOT NULL DEFAULT 540,
    "day_end_minute"    INTEGER        NOT NULL DEFAULT 1050,
    "buffer_minutes"    INTEGER        NOT NULL DEFAULT 5,
    "min_chunk_minutes" INTEGER        NOT NULL DEFAULT 25,
    "max_block_minutes" INTEGER        NOT NULL DEFAULT 90,
    "created_at"        TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at"        TIMESTAMPTZ(3) NOT NULL,
    CONSTRAINT "users_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "users_email_lowercase" CHECK ("email" = lower("email")),
    CONSTRAINT "users_display_name_length" CHECK (char_length("display_name") BETWEEN 1 AND 60),
    CONSTRAINT "users_workday_window" CHECK (
        "day_start_minute" BETWEEN 0 AND 1380
        AND "day_end_minute" BETWEEN 60 AND 1440
        AND "day_end_minute" - "day_start_minute" >= 60
    ),
    CONSTRAINT "users_buffer_range" CHECK ("buffer_minutes" BETWEEN 0 AND 30),
    CONSTRAINT "users_chunk_range" CHECK (
        "min_chunk_minutes" BETWEEN 10 AND 120
        AND "max_block_minutes" BETWEEN 30 AND 240
        AND "max_block_minutes" >= "min_chunk_minutes"
    )
);
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

CREATE TABLE "sessions" (
    "id"           UUID           NOT NULL,
    "user_id"      UUID           NOT NULL,
    "token_hash"   TEXT           NOT NULL,
    "expires_at"   TIMESTAMPTZ(3) NOT NULL,
    "created_at"   TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_used_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "sessions_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "sessions_token_hash_key" ON "sessions"("token_hash");
CREATE INDEX "sessions_user_id_idx" ON "sessions"("user_id");

CREATE TABLE "areas" (
    "id"          UUID           NOT NULL,
    "user_id"     UUID           NOT NULL,
    "name"        TEXT           NOT NULL,
    "color"       TEXT           NOT NULL DEFAULT 'blue',
    "archived_at" TIMESTAMPTZ(3),
    "created_at"  TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at"  TIMESTAMPTZ(3) NOT NULL,
    CONSTRAINT "areas_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "areas_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "areas_name_length" CHECK (char_length(btrim("name")) BETWEEN 1 AND 40),
    CONSTRAINT "areas_color_palette" CHECK (
        "color" IN ('slate', 'blue', 'teal', 'green', 'amber', 'orange', 'rose', 'violet')
    )
);
CREATE INDEX "areas_user_id_idx" ON "areas"("user_id");
-- Area names are unique per user, ignoring case.
CREATE UNIQUE INDEX "areas_user_id_lower_name_key" ON "areas"("user_id", lower("name"));

CREATE TABLE "tasks" (
    "id"               UUID            NOT NULL,
    "user_id"          UUID            NOT NULL,
    "area_id"          UUID,
    "title"            TEXT            NOT NULL,
    "notes"            TEXT            NOT NULL DEFAULT '',
    "estimate_minutes" INTEGER         NOT NULL,
    "priority"         "task_priority" NOT NULL DEFAULT 'NORMAL',
    "due_date"         DATE,
    "status"           "task_status"   NOT NULL DEFAULT 'OPEN',
    "closed_at"        TIMESTAMPTZ(3),
    "created_at"       TIMESTAMPTZ(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at"       TIMESTAMPTZ(3)  NOT NULL,
    CONSTRAINT "tasks_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "tasks_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "tasks_area_id_fkey" FOREIGN KEY ("area_id") REFERENCES "areas"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "tasks_title_length" CHECK (char_length(btrim("title")) BETWEEN 1 AND 120),
    CONSTRAINT "tasks_notes_length" CHECK (char_length("notes") <= 2000),
    CONSTRAINT "tasks_estimate_range" CHECK ("estimate_minutes" BETWEEN 5 AND 600),
    CONSTRAINT "tasks_closed_at_matches_status" CHECK (("status" = 'OPEN') = ("closed_at" IS NULL))
);
CREATE INDEX "tasks_user_id_status_idx" ON "tasks"("user_id", "status");
CREATE INDEX "tasks_area_id_idx" ON "tasks"("area_id");

CREATE TABLE "blocks" (
    "id"             UUID           NOT NULL,
    "user_id"        UUID           NOT NULL,
    "day"            DATE           NOT NULL,
    "start_minute"   INTEGER        NOT NULL,
    "end_minute"     INTEGER        NOT NULL,
    "kind"           "block_kind"   NOT NULL,
    "task_id"        UUID,
    "title"          TEXT,
    "pinned"         BOOLEAN        NOT NULL DEFAULT false,
    "status"         "block_status" NOT NULL DEFAULT 'PLANNED',
    "source"         "block_source" NOT NULL DEFAULT 'MANUAL',
    "started_at"     TIMESTAMPTZ(3),
    "finished_at"    TIMESTAMPTZ(3),
    "actual_minutes" INTEGER,
    "created_at"     TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at"     TIMESTAMPTZ(3) NOT NULL,
    CONSTRAINT "blocks_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "blocks_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "blocks_task_id_fkey" FOREIGN KEY ("task_id") REFERENCES "tasks"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    -- Wall-clock minutes inside one local day, at least five minutes long.
    CONSTRAINT "blocks_minutes_range" CHECK (
        "start_minute" >= 0 AND "end_minute" <= 1440 AND "end_minute" - "start_minute" >= 5
    ),
    -- TASK blocks point at a task; EVENT and BREAK blocks carry their own title instead.
    CONSTRAINT "blocks_kind_fields" CHECK (
        ("kind" = 'TASK' AND "task_id" IS NOT NULL)
        OR ("kind" <> 'TASK' AND "task_id" IS NULL AND "title" IS NOT NULL)
    ),
    CONSTRAINT "blocks_title_length" CHECK ("title" IS NULL OR char_length(btrim("title")) BETWEEN 1 AND 120),
    -- Only task work is timed: events and breaks are either planned or skipped.
    CONSTRAINT "blocks_kind_status" CHECK ("kind" = 'TASK' OR "status" IN ('PLANNED', 'SKIPPED')),
    CONSTRAINT "blocks_active_has_start" CHECK ("status" <> 'ACTIVE' OR "started_at" IS NOT NULL),
    CONSTRAINT "blocks_done_has_actual" CHECK (
        ("status" = 'DONE') = ("actual_minutes" IS NOT NULL)
        AND ("actual_minutes" IS NULL OR "actual_minutes" BETWEEN 1 AND 1440)
    ),
    -- No two live (non-skipped) blocks of one user may overlap on the same day. Deferred to commit
    -- time so a reflow can move several blocks inside one transaction.
    CONSTRAINT "blocks_no_overlap" EXCLUDE USING gist (
        "user_id" WITH =,
        "day" WITH =,
        int4range("start_minute", "end_minute") WITH &&
    ) WHERE ("status" <> 'SKIPPED') DEFERRABLE INITIALLY DEFERRED
);
CREATE INDEX "blocks_user_id_day_idx" ON "blocks"("user_id", "day");
CREATE INDEX "blocks_task_id_idx" ON "blocks"("task_id");
-- At most one running block per user.
CREATE UNIQUE INDEX "blocks_one_active_per_user" ON "blocks"("user_id") WHERE "status" = 'ACTIVE';
