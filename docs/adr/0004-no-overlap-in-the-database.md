---
status: accepted
date: 2026-12-30
---

# No overlapping blocks, enforced by the database

## Context and Problem Statement

A day plan is only useful if two live blocks never overlap. Overlaps can arise from two browser
tabs, a double-clicked "Apply", or a bug in the planner. How do we guarantee the invariant while
still letting reflow shuffle many blocks at once?

## Decision Drivers

- The invariant must hold under concurrent requests, not just in the happy path.
- Reflow moves several blocks in one transaction; intermediate states may overlap.
- Users need a helpful message naming the block in the way, not a raw database error.
- Prisma's schema language cannot express exclusion constraints or partial unique indexes.

## Considered Options

- Application checks only
- Application checks + per-user-day advisory locks + a deferrable `btree_gist` exclusion constraint,
  in hand-written SQL migrations
- Serializable transactions with retries

## Decision Outcome

Chosen option: **all three layers**. Services check for clashes first (so `409 OVERLAP` names the
block in the way), take `pg_advisory_xact_lock(hash(user, day))` before reading and writing a day,
and the `blocks_no_overlap` exclusion constraint on `(user_id, day, int4range(start, end))` for
non-skipped blocks is `DEFERRABLE INITIALLY DEFERRED`, so it is checked at commit. A partial unique
index allows one ACTIVE block per user. Migrations are hand-written SQL in Prisma's folder format,
applied by a small runner compatible with `_prisma_migrations`; a drift test keeps
`schema.prisma` and the database in step.

### Consequences

- Good, because integration tests firing 8 simultaneous bookings for one slot see exactly one
  success, and racing "Apply" requests never double-book.
- Good, because reflow can move blocks through each other inside one transaction.
- Good, because the production image does not need Prisma's native schema engine.
- Bad, because schema changes are written twice (Prisma schema and SQL); the drift test catches
  mistakes.
- Bad, because the `btree_gist` extension must be available (it ships with PostgreSQL and is a
  trusted extension).
