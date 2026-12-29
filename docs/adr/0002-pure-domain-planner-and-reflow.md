---
status: accepted
date: 2026-12-30
---

# Planner, reflow and calibration as pure, deterministic functions

## Context and Problem Statement

"Plan my day" and "Running late" are the heart of Dayblock. Users preview a plan and then apply it,
so the preview must match what is written. The rules (buffers, minimum and maximum block lengths,
anchors, bumping, calibration windows) have many edge cases. Where should this logic live, and what
should be stored?

## Decision Drivers

- Preview and apply must give identical results for identical data.
- Edge cases must be testable quickly, without a database or HTTP.
- Corrections (reopening a block, editing an estimate) must not leave stale derived data behind.

## Considered Options

- Pure functions in `src/domain`, called by services; derived values computed on read
- Logic inside the NestJS services, working directly on Prisma rows
- Storing derived values (needed minutes, factors, missed status) and updating them on change

## Decision Outcome

Chosen option: **pure functions on plain data** (`planDay`, `reflow`, `calibrate`, `neededMinutes`,
`nextStatus`, `reviewDay`), with ties broken by id so output is deterministic. Services load the
data, take an advisory lock when applying, call the function and write its result. Nothing derived
is stored: "missed" is computed from the clock, needs and factors from blocks and tasks.

### Consequences

- Good, because the planner and reflow are covered by fast unit tests (60+), and preview/apply
  consistency follows from calling the same function under a lock.
- Good, because edits anywhere are reflected everywhere on the next read.
- Bad, because some reads do a little more work (calibration reads up to 300 finished tasks); fine
  for a personal planner, and an obvious place for caching later.
