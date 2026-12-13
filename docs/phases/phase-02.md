# Phase 2: Mobile-first dashboard and PWA installation

**Goal:** every screen reachable on a phone, the app installable from Chrome on Android, and
previously opened screens usable offline.

## Delivered

### Screens (all 10)

| Screen | Route | Backed by |
| --- | --- | --- |
| Home dashboard | `/` | `GET /api/dashboard`: workflow, run and failure counts, recent workflows and runs, live server status |
| My Workflows | `/workflows` | `GET/POST /api/workflows`, `PATCH`/`DELETE /api/workflows/{id}`: search, create, rename, delete |
| Workflow Builder | `/workflows/{id}` | `GET /api/workflows/{id}`; full screen with no bottom bar. The canvas itself is Phase 3 |
| Node Library | `/nodes` | Catalogue of all 41 planned nodes with search, category filter and a detail sheet |
| AI Agents | `/agents` | `GET /api/agents` (empty until Phase 9) |
| Integrations | `/integrations` | Catalogue with the credential each needs and the phase that enables it |
| Execution History | `/executions` | `GET /api/executions` with status filter (empty until Phase 6) |
| Credentials | `/credentials` | `GET /api/credentials`, metadata only; secrets are never sent to the browser |
| Templates | `/templates` | `GET /api/templates`; lists the 9 planned templates until they are seeded in Phase 10 |
| Settings | `/settings` | Theme, install, update check, account, sign out |

Empty screens say what will fill them and when. No button does nothing.

### Navigation and look

- Phones: bottom bar (Home, Workflows, Executions, AI Agents, More). More lists the other five.
- Desktop (768 px and up): grouped side rail with every screen.
- Bottom sheets on phones, centred dialogs on larger screens, built on `<dialog>` (focus trap,
  Escape, backdrop for free).
- Light, dark and system themes. The choice is applied before first paint, so no flash.
- Page enter, sheet and toast animations; all reduced to near zero under
  `prefers-reduced-motion`.
- Touch targets are at least 44 px.

### PWA

- `app/manifest.ts`: standalone display, portrait, theme and background colours (Android builds the
  splash screen from these and the 512 px icon), 192/512 standard and maskable icons, shortcuts.
- `public/sw.js`, generated at build time from `scripts/sw.template.js` with a unique version:
  - `/_next/static/*`: cache first (files are content-hashed).
  - Pages: network first, then the cached copy, then `/offline`.
  - `/api/*` and `/ws/*`: never cached. Data and auth always come from the server.
- Install: the browser's `beforeinstallprompt` is captured and offered as an **Install** card on
  Home and Settings, only when the browser says the app is installable.
- Updates: a new worker waits, a toast offers **Reload**, and the page reloads only after the user
  accepts. Settings has **Check for updates**.
- Network status banner. It says plainly that workflows run on the server and need a connection.
- Offline sign-in state: a non-secret profile (name, email, workspace) is kept so the signed-in
  shell opens offline; no token is stored. On reconnect a real session is restored automatically.

Background sync is used from Phase 3, when there are offline drafts to sync.

## Fixes made along the way

- **Refresh token races.** Two tabs, or a reload that aborts a refresh after the server rotated the
  token, presented the previous token and triggered theft detection, signing the user out. A
  rotated token is now accepted for 30 seconds; after that, reuse still revokes the session.
- **Service worker first install** fired `controllerchange` and reloaded the page mid-typing. The
  page now reloads only after the user accepts an update.

## Tests

| Suite | Count |
| --- | --- |
| API (pytest, real Postgres + Redis) | 31 |
| Web unit (Vitest) | 8 |
| Playwright, Pixel 7 + 1440x900 | 10 tests x 2 viewports = 20 |

The Playwright suite covers every screen via the real navigation (no horizontal scroll on either
viewport), workflow create/open/rename/search/delete, theme persistence, the node detail sheet as a
bottom sheet, manifest install criteria, the service worker taking control, an offline reload of the
signed-in app, the offline fallback page, and recovery when the network returns. It runs against
the production build, which is what Docker serves.
