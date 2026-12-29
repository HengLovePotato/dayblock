# How-to guides

## Run Dayblock locally without Docker

Requirements: Node 22.12+ and PostgreSQL 16.

```bash
createuser -P dayblock            # password: dayblock (or change .env)
createdb -O dayblock dayblock
createdb -O dayblock dayblock_test
cp apps/api/.env.example apps/api/.env
npm install
npm run db:migrate && npm run db:seed
npm run dev                       # API on :3000, web on http://localhost:5173
```

`npm install` runs `prisma generate`, which does not need Prisma's schema engine. If
`binaries.prisma.sh` is blocked on your network, install with
`PRISMA_SCHEMA_ENGINE_BINARY=/bin/true npm install`; migrations never need it either.

## Run with Docker

```bash
cp .env.example .env    # optional: change WEB_PORT or turn off SEED_DEMO
docker compose up --build
```

The API container applies migrations and (by default) re-seeds the demo accounts on every start.

## Run the tests

```bash
npm test                 # API unit + integration (needs TEST_DATABASE_URL) and web component tests
npm run test --workspace apps/api -- --project unit   # pure domain tests only, no database
npm run build && npm run db:seed && npm run test:e2e  # Playwright, desktop + mobile
```

Integration tests rebuild the test database from the migrations once per run and pin "now" with a
test clock. Point Playwright at an installed Chrome with `PW_EXECUTABLE_PATH=/usr/bin/google-chrome`
or run `npx playwright install chromium` first.

## Change the database schema

1. Edit `apps/api/prisma/schema.prisma`.
2. Add `apps/api/prisma/migrations/<YYYYMMDDHHMMSS>_<name>/migration.sql` with the matching SQL
   (never edit an applied migration; the runner refuses changed checksums).
3. `npm run db:generate && npm run db:migrate && npm test`. The schema drift test checks that the
   two agree.

## Update the OpenAPI document

```bash
npm run openapi:export   # writes docs/openapi.yaml from the NestJS decorators and DTOs
```

CI runs the export and fails if `docs/openapi.yaml` changed.

## Deploy

Build the two images from the repository root (`apps/api/Dockerfile`, `apps/web/Dockerfile`), run
them next to PostgreSQL 16 as in `docker-compose.yml`, and put a TLS proxy in front of the web
container. Set `COOKIE_SECURE=true`, a strong database password, and `SEED_DEMO=false` in
production.
