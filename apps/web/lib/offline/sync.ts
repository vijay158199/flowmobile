/**
 * Pushes device drafts to the server.
 *
 * - A workflow created offline is first created with its client id (POST is idempotent for the
 *   same id), then its draft is saved.
 * - Drafts are saved with the server revision they were based on. If someone else saved in
 *   between, the server answers 409 and the draft is marked as a conflict for the user to resolve;
 *   nothing is overwritten silently.
 * - Only network failures are retried automatically (on reconnect, app start, or Background Sync).
 */
import { ApiError, api } from "@/lib/api/client";
import type { Workflow } from "@/lib/api/types";
import type { WorkflowDoc } from "@/lib/workflow/types";

import { getDraft, listDrafts, updateDraft, type LocalDraft } from "./db";

export type SyncResult = "synced" | "offline" | "conflict" | "error" | "skipped";

interface DraftOut {
  draft: WorkflowDoc;
  draft_rev: number;
  updated_at: string;
}

type Listener = (workflowId: string) => void;
const listeners = new Set<Listener>();

/** Notified whenever a draft record changes because of a sync. */
export function onDraftsChanged(fn: Listener) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
export function emitDraftChanged(workflowId: string) {
  for (const fn of listeners) fn(workflowId);
}

// One sync per workflow at a time; a request made while one runs is queued behind it.
const running = new Map<string, Promise<SyncResult>>();

export function syncDraft(workflowId: string, opts: { force?: boolean } = {}): Promise<SyncResult> {
  const prev = running.get(workflowId) ?? Promise.resolve<SyncResult>("skipped");
  const next = prev.catch(() => "error" as const).then(() => doSync(workflowId, opts));
  running.set(workflowId, next);
  void next.finally(() => {
    if (running.get(workflowId) === next) running.delete(workflowId);
  });
  return next;
}

async function doSync(workflowId: string, { force = false }: { force?: boolean }): Promise<SyncResult> {
  const d = await getDraft(workflowId);
  if (!d || (!d.dirty && !d.pendingCreate)) return "skipped";
  if (d.conflict && !force) return "conflict";

  try {
    if (d.pendingCreate) {
      await api<Workflow>("/api/workflows", {
        method: "POST",
        body: JSON.stringify({ id: d.workflowId, name: d.name }),
      });
      await updateDraft(workflowId, (cur) => (cur ? { ...cur, pendingCreate: false } : null));
      emitDraftChanged(workflowId);
    }

    const snapshotAt = d.updatedAt;
    const out = await api<DraftOut>(`/api/workflows/${workflowId}/draft`, {
      method: "PUT",
      body: JSON.stringify({ draft: { ...d.doc, name: d.name }, base_rev: d.baseRev, force }),
    });
    await updateDraft(workflowId, (cur) =>
      cur
        ? {
            ...cur,
            baseRev: out.draft_rev,
            // Edits made while the request was in flight are still unsynced.
            dirty: cur.updatedAt !== snapshotAt,
            conflict: null,
            error: null,
          }
        : null,
    );
    emitDraftChanged(workflowId);
    return "synced";
  } catch (e) {
    if (!(e instanceof ApiError) || e.status === 0) return "offline";
    if (e.status === 409 && isConflict(e.details)) {
      const { server_rev, server_draft } = e.details as ConflictBody;
      await updateDraft(workflowId, (cur) =>
        cur ? { ...cur, conflict: { serverRev: server_rev, serverDoc: server_draft }, error: null } : null,
      );
      emitDraftChanged(workflowId);
      return "conflict";
    }
    if (e.status === 401 || e.status === 429 || e.status >= 500) return "offline"; // retry later
    await updateDraft(workflowId, (cur) => (cur ? { ...cur, error: e.message } : null));
    emitDraftChanged(workflowId);
    return "error";
  }
}

interface ConflictBody {
  server_rev: number;
  server_draft: WorkflowDoc;
}

function isConflict(body: unknown): body is ConflictBody {
  return !!body && typeof body === "object" && "server_rev" in body && "server_draft" in body;
}

/** Sync every unsynced draft this user has on the device. */
export async function syncAll(userId: string): Promise<void> {
  let drafts: LocalDraft[];
  try {
    drafts = await listDrafts(userId);
  } catch {
    return;
  }
  for (const d of drafts) {
    if ((d.dirty || d.pendingCreate) && !d.conflict) {
      if ((await syncDraft(d.workflowId)) === "offline") break;
    }
  }
}

/** Ask the browser to run the service worker's sync when connectivity returns (Chromium only). */
export async function requestBackgroundSync() {
  try {
    const reg = (await navigator.serviceWorker?.ready) as
      | (ServiceWorkerRegistration & { sync?: { register(tag: string): Promise<void> } })
      | undefined;
    await reg?.sync?.register("fm-sync-drafts");
  } catch {
    /* unsupported or denied: the app syncs on reconnect and on next open instead */
  }
}
