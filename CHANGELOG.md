# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project
adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.1.0] - 2026-12-30

### Added

- Accounts with email and password, opaque session cookies (or Bearer tokens), time zone and
  planner settings: working hours, buffer between blocks, shortest and longest task block.
- Areas with colours, archive and case-insensitive unique names.
- Tasks with estimates, priority, due dates and notes; complete, drop, reopen; delete only without
  logged time. Every task shows logged, scheduled, expected and still-needed minutes.
- Day timeline for any date: task, event and break blocks, free gaps you can click to fill, a
  "now" line, missed blocks, skipped list and day totals.
- **Plan my day**: places open tasks into free time (due soon first, then priority), splits long
  work into bounded blocks, respects the buffer and "now", previews before applying and reports
  what does not fit.
- **Running late**: reflows unfinished work from now around events, pinned blocks and the running
  block, and skips blocks that no longer fit the working day.
- Block timer with one running block at a time; finish with logged minutes and optionally finish
  the task; log blocks afterwards, stop, reopen, skip and restore.
- Estimate calibration: per-area and overall factors from the median of recent finished tasks,
  used by the planner once there are three samples.
- Daily review (follow-through, time by area, estimate accuracy, carry-over with one-click planning
  for tomorrow) and a weekly focus chart compared with last week.
- PostgreSQL guarantees: deferred no-overlap exclusion constraint, one running block per user,
  CHECK constraints for every documented range.
- Demo data for two accounts, Docker Compose stack, GitHub Actions CI, OpenAPI document,
  architecture docs, ADRs and diagrams.

[Unreleased]: https://github.com/HengLovePotato/dayblock/compare/v0.1.0...HEAD
[0.1.0]: https://github.com/HengLovePotato/dayblock/releases/tag/v0.1.0
