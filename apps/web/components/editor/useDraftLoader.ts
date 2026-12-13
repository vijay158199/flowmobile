"use client";

import { useCallback, useEffect, useState } from "react";

import { ApiError, api } from "@/lib/api/client";
import type { Workflow } from "@/lib/api/types";
import { deleteDraft, getDraft, putDraft, type LocalDraft } from "@/lib/offline/db";
import { normalizeDoc } from "@/lib/workflow/convert";
import type { WorkflowDoc } from "@/lib/workflow/types";

import { takeUnsaved } from "./useAutosave";

export type LoadState =
  | { status: "loading" }
  | { status: "ready"; draft: LocalDraft; source: "server" | "device" }
  | { status: "error"; message: string; offline?: boolean };

/**
 * Decides which copy of a workflow the editor opens:
 * - unsynced edits on this device win (they are pushed to the server right after);
 * - otherwise the server copy, which is also stored on the device so it opens offline next time;
 * - offline, the device copy if there is one.
 */
export function useDraftLoader(workflowId: string | null, userId: string | undefined) {
  const [state, setState] = useState<LoadState>({ status: "loading" });
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    if (!workflowId || !userId) return;
    let alive = true;
    const set = (s: LoadState) => alive && setState(s);

    (async () => {
      let local = await getDraft(workflowId).catch(() => undefined);
      if (local && local.userId !== userId) local = undefined; // another account's copy on a shared device
      // An edit made just before the page unloaded that didn't reach IndexedDB in time.
      const stashed = takeUnsaved(workflowId);
      if (local && stashed && stashed.at > local.updatedAt) {
        local = { ...local, doc: normalizeDoc(stashed.doc), dirty: true, updatedAt: stashed.at };
        await putDraft(local).catch(() => undefined);
      }
      const hasUnsynced = !!local && (local.dirty || local.pendingCreate || !!local.conflict);

      try {
        const [wf, dr] = await Promise.all([
          api<Workflow>(`/api/workflows/${workflowId}`),
          api<{ draft: WorkflowDoc; draft_rev: number }>(`/api/workflows/${workflowId}/draft`),
        ]);
        if (local && hasUnsynced) {
          const updated = { ...local, name: wf.name };
          await putDraft(updated);
          return set({ status: "ready", draft: updated, source: "device" });
        }
        const fresh: LocalDraft = {
          workflowId,
          userId,
          name: wf.name,
          doc: normalizeDoc(dr.draft),
          baseRev: dr.draft_rev,
          dirty: false,
          pendingCreate: false,
          updatedAt: Date.now(),
          conflict: null,
          error: null,
        };
        await putDraft(fresh).catch(() => undefined);
        set({ status: "ready", draft: fresh, source: "server" });
      } catch (e) {
        const status = e instanceof ApiError ? e.status : 0;
        if (status === 0 || status === 401 || status >= 500) {
          if (local) return set({ status: "ready", draft: local, source: "device" });
          return set({
            status: "error",
            offline: true,
            message: "This workflow isn't saved on this device yet. Connect to the internet to open it.",
          });
        }
        if (status === 404) {
          if (local?.pendingCreate) return set({ status: "ready", draft: local, source: "device" });
          if (local && !hasUnsynced) await deleteDraft(workflowId).catch(() => undefined);
          return set({ status: "error", message: "This workflow was deleted or you don't have access to it." });
        }
        set({ status: "error", message: e instanceof Error ? e.message : String(e) });
      }
    })();

    return () => {
      alive = false;
    };
  }, [workflowId, userId, nonce]);

  const reload = useCallback(() => {
    setState({ status: "loading" });
    setNonce((n) => n + 1);
  }, []);

  return { state, reload };
}
