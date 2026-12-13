# Architecture

The full design (database, workflow JSON schema, node contract, execution engine, AI adapter,
security and the 12-phase plan) was reviewed before implementation. This page records what the
code follows.

## Services

```text
Phone / browser (PWA) ──HTTPS──▶ Caddy ──/api, /ws──▶ API (FastAPI) ──▶ PostgreSQL 16 + pgvector
                                   │                     │
                                   └──── everything else ▶ Web (Next.js)
                                                         └──▶ Redis ◀── Worker (Celery) ◀── Scheduler (beat)
```

- **Web** draws and edits workflows. It holds no secrets and runs nothing privileged.
- **API** owns authentication, validation, the credential vault and the live-update WebSocket.
- **Worker** runs executions; **Scheduler** fires timed and polling triggers.
- **Object storage** for uploads and generated files is added in Phase 7 (see decisions below).
- **Sandbox** for custom code is added in Phase 12.

## Authentication

- Passwords: Argon2id.
- Access token: HS256 JWT, 15 minutes, returned in the JSON body and kept **in memory** by the web
  app (never `localStorage`).
- Refresh token: random 384-bit value in an `httpOnly`, `SameSite=Lax` cookie scoped to
  `/api/auth` (`Secure` in production). Only its SHA-256 hash is stored, in `sessions`.
- Refresh rotates the token. A rotated token is still accepted for 30 seconds (two tabs, or a
  reload that aborted a refresh); presenting it later is treated as theft and revokes the session.
- Every authenticated request checks that the session is still active, so sign-out is immediate.
- Login, register and refresh are rate-limited per IP with a Redis sliding window.
- Logins, failed logins, registrations, sign-outs and token reuse are written to `audit_logs`.

## Database

18 tables, created by `apps/api/migrations/versions/20261213_0001_initial_schema.py`:

| Group | Tables |
| --- | --- |
| Identity | users, workspaces, workspace_members, sessions, api_tokens |
| Workflows | workflows, workflow_versions, workflow_triggers, templates |
| Execution | executions, execution_steps, execution_logs, files |
| AI and secrets | credentials, agents, knowledge_bases, kb_chunks, audit_logs |

IDs are UUIDv7. Every user-owned row carries `workspace_id`. CI checks that the migration matches
the models (`alembic check`) and that it rolls back cleanly.

## Decisions changed during implementation

| Decision | Plan | Now | Why |
| --- | --- | --- | --- |
| Object storage | MinIO in Docker | Chosen in Phase 7 | MinIO no longer publishes community Docker images. Candidates: SeaweedFS or Garage (S3 API), or a local volume. |
| Frontend version | Next.js 15 | Next.js 16.5 | Current stable release at build time. |
