# Phase 1: Architecture and foundation

**Goal:** a running stack with real accounts, so every later phase builds on working plumbing.

## Delivered

- Monorepo: `apps/api`, `apps/worker`, `apps/web`, `infra`, `docs`, CI.
- Docker Compose with PostgreSQL (pgvector), Redis, a one-shot migration job, API, Celery worker,
  Celery beat, web and Caddy. Production overrides in `docker-compose.prod.yml`.
- FastAPI app with `/api/health/live`, `/api/health/ready` (checks Postgres and Redis for real),
  and auth: `register`, `login`, `refresh`, `logout`, `me`.
- Alembic migration for all 18 tables.
- Celery app with queues (`default`, `executions`), late acks, time limits, and a beat heartbeat.
- Next.js app shell: sign-in and registration screens, session restore on reload, bottom
  navigation on phones and a side rail on desktop, Home (workspace and live server status) and
  Settings (account and sign out). Light and dark themes follow the system setting.

Only screens that work end to end are in the navigation. The other eight screens arrive in Phase 2.

## Tests

| Suite | Count | What it proves |
| --- | --- | --- |
| API (pytest, real Postgres + Redis) | 21 | Registration, login, refresh rotation, token-reuse revocation, immediate sign-out, rate limits, audit rows, Argon2id hashing, schema and extensions, production config guards |
| Worker (pytest, real Celery worker) | 2 | Broker round-trip and beat schedule |
| Web unit (Vitest) | 5 | Bearer token handling, refresh-and-retry, shared refresh, error messages, offline detection |
| End to end (Playwright) | 4 tests x 2 viewports | Pixel 7 (412x915) and desktop (1440x900): redirect when signed out, register, live server status, reload keeps session, sign out, sign in, wrong-password error, 44 px touch targets, no horizontal scroll |

## Verified locally

- All suites above pass, plus lint, format and type checks.
- The production web build (`next build`, standalone) passes the same end-to-end tests.
- `alembic upgrade`, `check`, `downgrade base`, `upgrade` round-trip cleanly.
- Full `docker compose up` is verified in CI (the build sandbox could not pull every base image).

## Known limits, by design for this phase

- No PWA manifest or service worker yet (Phase 2).
- No dark-mode toggle; the theme follows the system (Phase 2 adds the toggle).
- Credentials, agents and workflow tables exist but have no endpoints yet.
