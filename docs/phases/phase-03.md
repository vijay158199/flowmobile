# Phase 3: Workflow canvas

**Goal:** build workflows with your fingers on a phone (and with a mouse on desktop), keep every
edit safe on the device, and save it to the server without ever silently overwriting someone
else's work, including when the phone is offline.

## Delivered

### Canvas (`/workflows/edit?id=…`)

| Gesture / action | Phone | Desktop |
| --- | --- | --- |
| Move a node | Drag with one finger | Drag |
| Pan | Drag empty canvas | Drag empty canvas |
| Zoom | Pinch | Wheel, + / − buttons, minimap |
| Select | Tap | Click; Shift / Ctrl / Cmd for more; Shift-drag for a box |
| Connect | Drag from an output dot to an input dot, **or tap one dot then the other** | Same |
| Context menu | Long-press a node, connection or empty canvas | Right-click |
| Add a node | **Add node** button, **Add after** on a selected node (places and connects it), or long-press → **Add node here** | Same, plus `N` |
| Rename, duplicate, disable, delete | Selection bar at the bottom, or the context menu | Same, plus `Ctrl+D`, `Delete` / `Backspace` |
| Undo / redo | Top bar | Top bar, `Ctrl+Z`, `Ctrl+Shift+Z` / `Ctrl+Y` |
| Fit, select all, export, import | `⋯` menu | Same, plus `Ctrl+A` |

- Nodes show their category colour, name, type, an **Off** badge when disabled, and one labelled
  dot per named output (IF: True / False, Switch: Case 1–3 / Default, …). Triggers have no input.
- Connection rules are checked while dragging and again on drop: no self-loops, no duplicates,
  only handles the node type has. The server enforces the same rules (see below).
- Dots are 14 px with a 38 px invisible touch target; named outputs sit 28 px apart so a finger
  hits the one it aims at.
- The node drawer lists all 41 catalogue nodes with search. Each says which phase makes it run;
  configuring a node's parameters is Phase 4.
- Undo history holds 100 steps and covers add, delete, move, connect, rename, duplicate,
  disable, import and "use the other version".
- The minimap is shown on desktop only; on phones it would cover the canvas.
- Viewers and runners get a read-only canvas (no drag, connect, delete or saving).

### Saving

1. Every change is written to IndexedDB on the device (debounced 700 ms). The top bar shows
   **Saving…** from the moment there is an unsaved edit.
2. Then it is sent with `PUT /api/workflows/{id}/draft` and the revision it was based on.
3. If someone else saved since (another tab, device or person), the server answers **409** with
   its copy. Nothing is overwritten: a sheet asks **Keep my version** (saves with `force`) or
   **Use the other version** (replaces the canvas; undo brings yours back).
4. Pan and zoom are kept on the device only, so moving around the canvas doesn't create server
   revisions.
5. On tab hide, reload or close, a pending edit is also written synchronously to
   `localStorage` (`fm.unsaved.<id>`), because an IndexedDB write may not finish during unload. The
   next load folds it back in.

Status values: **Saved**, **Saving…**, **Saved on this device** (offline or waiting to sync),
**Changed elsewhere** (tap to choose), **Not saved to server** (tap to retry; the reason is shown,
for example a validation error).

### Offline

- The service worker now precaches `/workflows` and `/workflows/edit`, plus every `/_next/static`
  file those pages reference, at install. The editor is one static route for all workflows, so any
  workflow saved on the device opens offline even if it was never opened in this browser session.
- Every workflow opened online is stored on the device, so it opens offline later.
- **New workflow** works offline: it gets a client-generated UUID and is created on the server on
  the next sync (`POST /api/workflows` with that id is idempotent).
- The workflows screen shows **On this device only** for anything not yet on the server.
- Sync runs on app start, on reconnect, and through Background Sync (`fm-sync-drafts`). With the
  app closed, the service worker exchanges the httpOnly refresh cookie for a short-lived access
  token and saves the drafts itself. Background Sync exists in Chromium browsers (Chrome, Edge,
  Samsung Internet on Android); elsewhere drafts sync the next time the app is opened online.
  Android may delay or skip background work; nothing here promises it runs while the app is
  closed, and **workflows never execute offline**: running is always on the server (Phase 6).
- Drafts are stored per user. Sign-out deletes the device copies the server already has and keeps
  unsynced work (still tied to its owner, never shown to or synced as another account).

### API

| Endpoint | Change |
| --- | --- |
| `POST /api/workflows` | Optional client `id`. Same id in the same workspace returns the existing workflow (200); an id used elsewhere or by a deleted workflow returns 409 |
| `GET /api/workflows/{id}/draft` | New. The draft document and its revision |
| `PUT /api/workflows/{id}/draft` | New. Body `{draft, base_rev, force}`. Validates structure (below), max 1 MB (413), row-locked; 409 with `server_rev` and `server_draft` on a stale `base_rev` unless `force` |

Structural validation (`app/schemas/workflow_def.py`, schema version 1): unknown fields rejected;
id, type and handle patterns; at most 500 nodes and 2,000 edges; unique node ids, unique node
names (case-insensitive), unique edge ids; edges must point at existing nodes; no self-loops; no
duplicate connections; positions for missing nodes are dropped. Per-node-type parameter
validation comes with the node registry in Phases 4–5.

## Code map

| Path | What |
| --- | --- |
| `apps/web/lib/workflow/` | Document types, document ⇄ React Flow conversion, connection rules, import parsing, undo history, editor route |
| `apps/web/lib/offline/db.ts` | IndexedDB draft store (shared contract with the service worker) |
| `apps/web/lib/offline/sync.ts` | Create-then-save sync with optimistic locking, per-workflow queue |
| `apps/web/components/editor/` | `WorkflowEditor` (loads device or server copy), `EditorCanvas` (graph state, gestures, actions), `WorkflowNode`, `NodeDrawer`, `ContextMenu`, `EditorTopBar`, `SelectionBar`, `EditorSheets`, `useAutosave`, `useDraftLoader`, `useLongPress` |
| `apps/web/components/pwa/DraftSyncer.tsx` | Syncs on start, reconnect and Background Sync messages |
| `apps/web/components/workflows/DeviceDrafts.tsx` | "On this device only" list |
| `apps/web/scripts/sw.template.js` | Precache of editor routes and their assets; Background Sync handler |

The canvas only edits a JSON document. It has no way to run anything, and the server treats the
document as untrusted input.

## Changed from Phase 2

- The builder moved from `/workflows/{id}` to `/workflows/edit?id={id}` so one cached page serves
  every workflow offline. Old links redirect.
- Creating a workflow now opens it on the canvas instead of staying on the list.

## Tests

- API: 37 tests (`apps/api/tests/test_drafts.py` adds draft save, conflict, force, validation, size
  limit, workspace isolation and idempotent create).
- Web unit: 20 tests, including conversion round-trip, connection rules, import validation,
  history bounds, and sync against a fake IndexedDB (create-then-save, conflict, force, offline,
  validation error, per-user isolation, sign-out cleanup).
- End-to-end on Pixel 7 and 1440×900 (29 pass, 1 phone-only test skipped on desktop): build with
  add-after, undo/redo, tap-to-connect, long-press / right-click menu, rename validation, server
  copy check and reload; export and import (including a bad file and undo); conflict resolution;
  building a workflow fully offline, reloading offline, then syncing on reconnect; one-finger drag
  and two-finger pinch on the phone (real touch events).

## Performance (headless Chromium, Pixel 7 emulation)

- Editor route JavaScript: 278 KB gzip in total (the list screen is 188 KB; React Flow is most of
  the difference). It is loaded only on the editor route.
- Importing a 300-node, 299-connection workflow: rendered in 140 ms, saved to the server in
  1.4 s. Panning it with a finger held 60 fps (p95 frame 16.8 ms).

## Not in this phase

- Node parameters and credentials (Phase 4), typed schema checks (Phase 5), running (Phase 6).
- Live multi-user editing. Concurrent saves are detected and resolved, not merged.
