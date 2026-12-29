---
status: accepted
date: 2026-12-30
---

# React single-page app with a NestJS + Prisma API

## Context and Problem Statement

Dayblock needs an interactive day view (a timeline you click, dialogs that preview plans, a live
timer) on top of business logic that must be correct under concurrency and time zones. Which stack
gives a typed, testable full-stack TypeScript app that is easy to run with one command?

## Decision Drivers

- One language end to end, with types shared in spirit between API DTOs and web types.
- A structured backend (modules, guards, validation, OpenAPI) rather than hand-rolled routing.
- A database client that keeps up with PostgreSQL features we need (exclusion constraints, partial
  indexes) without fighting it.
- Fast component tests in jsdom and a static web build that nginx can serve.

## Considered Options

- React (Vite) SPA + NestJS + Prisma
- Next.js full stack (server components + route handlers)
- SvelteKit full stack with Drizzle

## Decision Outcome

Chosen option: **React (Vite) SPA + NestJS 12 + Prisma 7 (pg adapter)**, because the timeline is a
highly interactive client-side view, NestJS gives guards, DTO validation and OpenAPI generation out
of the box, and Prisma's typed client works well with hand-written SQL migrations
([ADR 0004](0004-no-overlap-in-the-database.md)). Prisma 8.0 had just been released; the 7.10 line
was kept because its PostgreSQL driver adapter was the current stable one.

### Consequences

- Good, because the API is a clean REST contract (exported to `docs/openapi.yaml`) that other
  clients could use.
- Good, because the web app is static files behind nginx, which also keeps the session cookie
  same-origin by proxying `/api`.
- Bad, because there are two build pipelines and two packages to keep in step (npm workspaces).
- Bad, because NestJS decorators need SWC in Vitest (esbuild does not emit decorator metadata).
