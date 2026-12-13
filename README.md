# FlowMobile

A mobile-first AI workflow automation platform, installable as a PWA on Android. Workflows are
built on the phone and **run on the server**: the browser never holds API keys and never executes
a node.

| Part | Path | Stack |
| --- | --- | --- |
| Web app (PWA) | `apps/web` | Next.js 16, React 19, TypeScript, Tailwind CSS 4, Zustand |
| API | `apps/api` | FastAPI, SQLAlchemy 2 (async), Alembic, PostgreSQL 16 + pgvector, Redis |
| Worker and scheduler | `apps/worker` | Celery 5 on Redis |
| Workflow engine (shared) | `packages/engine` | Python: node registry, credential types, validation |
| Infrastructure | `infra` | Docker Compose, Caddy (HTTPS entry point) |
| Docs | `docs` | Architecture and one page per phase |

## Run the whole stack

```bash
cd infra
cp .env.example .env        # set POSTGRES_PASSWORD at least
docker compose up --build
```

Open <http://localhost:8080>. To try it on your Android phone, open `http://<your-computer-ip>:8080`
on the same Wi-Fi network (keep `COOKIE_SECURE=false` for plain HTTP; use HTTPS in production).

## Develop without Docker

Needs Python 3.12+, [uv](https://docs.astral.sh/uv/), Node 22, pnpm 10, PostgreSQL 16 with
pgvector, and Redis 7.

```bash
# API  (http://localhost:8000/api/docs)
cd apps/api && uv sync
uv run alembic upgrade head
COOKIE_SECURE=false uv run uvicorn app.main:app --reload

# Worker and scheduler
cd apps/worker && uv sync
uv run celery -A worker.celery_app worker -Q default,executions
uv run celery -A worker.celery_app beat

# Web  (http://localhost:3000, proxies /api to the API)
pnpm install
API_PROXY_URL=http://localhost:8000 pnpm dev:web
```

## Tests

```bash
cd apps/api && uv run pytest          # real Postgres + Redis, no mocks
cd apps/worker && uv run pytest       # real Celery worker round-trip
pnpm --filter web test                # unit tests
pnpm --filter web test:e2e            # Playwright: Pixel 7 + 1440x900, against a running stack
```

CI runs all of the above, then boots the Docker stack and runs the end-to-end tests through Caddy.

## Status

Built in 12 phases; see [`docs/phases`](docs/phases). Done: Phase 1 (foundation and
authentication), Phase 2 (all screens, installable PWA, offline shell), Phase 3 (touch-first
workflow canvas with offline drafts and conflict-safe saving) and Phase 4 (node registry for 41
node types, generated settings pages with inline errors, encrypted write-only credentials). Next:
workflow schema and server-side validation (Phase 5).
