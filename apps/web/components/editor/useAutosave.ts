"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { getDraft, updateDraft, type LocalDraft } from "@/lib/offline/db";
import { onDraftsChanged, requestBackgroundSync, syncDraft, type SyncResult } from "@/lib/offline/sync";
import type { WorkflowDoc } from "@/lib/workflow/types";
import { useSession } from "@/stores/session";
import { useUi } from "@/stores/ui";

const unsavedKey = (id: string) => `fm.unsaved.${id}`;

function stashUnsaved(id: string, doc: WorkflowDoc) {
  try {
    localStorage.setItem(unsavedKey(id), JSON.stringify({ doc, at: Date.now() }));
  } catch {
    /* quota or storage disabled: the async IndexedDB write is the only copy */
  }
}

function clearUnsaved(id: string) {
  try {
    localStorage.removeItem(unsavedKey(id));
  } catch {
    /* ignore */
  }
}

/** An edit stashed during unload that may not have reached IndexedDB. Removes it once read. */
export function takeUnsaved(id: string): { doc: WorkflowDoc; at: number } | null {
  try {
    const raw = localStorage.getItem(unsavedKey(id));
    if (!raw) return null;
    localStorage.removeItem(unsavedKey(id));
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export type SaveStatus = "saved" | "saving" | "local" | "conflict" | "error" | "readonly";

const DEBOUNCE_MS = 700;

/** The parts of a document the server cares about. Viewport changes are kept on the device only. */
const contentKey = (d: WorkflowDoc) => JSON.stringify({ ...d, ui: { positions: d.ui.positions } });

/**
 * Saves the canvas to the device after each change (debounced), then pushes it to the server when
 * there is a connection. Returns the status shown in the top bar and the conflict, if any.
 */
export function useAutosave({
  draft,
  readOnly,
  getDoc,
  changeKey,
}: {
  draft: LocalDraft;
  readOnly: boolean;
  /** Current document built from the canvas. */
  getDoc: () => WorkflowDoc;
  /** Changes whenever the canvas may have changed; triggers a debounced save. */
  changeKey: unknown;
}) {
  const id = draft.workflowId;
  const [status, setStatus] = useState<SaveStatus>(() =>
    readOnly ? "readonly" : draft.conflict ? "conflict" : draft.dirty || draft.pendingCreate ? "local" : "saved",
  );
  const [error, setError] = useState<string | null>(draft.error ?? null);
  const [conflict, setConflict] = useState<LocalDraft["conflict"]>(draft.conflict ?? null);
  const lastContent = useRef<string | null>(null);
  const lastFull = useRef<string | null>(null);
  const op = useRef(0);
  const online = useUi((s) => s.online);
  const offlineSession = useSession((s) => s.offlineSession);

  const applyResult = useCallback(
    async (r: SyncResult, ticket: number) => {
      if (ticket !== op.current) return;
      if (r === "synced" || r === "skipped") {
        const d = await getDraft(id);
        setStatus(d?.dirty ? "local" : "saved");
        setError(null);
      } else if (r === "offline") {
        setStatus("local");
        void requestBackgroundSync();
      } else if (r === "conflict") {
        const d = await getDraft(id);
        setConflict(d?.conflict ?? null);
        setStatus("conflict");
      } else {
        const d = await getDraft(id);
        setError(d?.error ?? "Couldn't save to the server.");
        setStatus("error");
      }
    },
    [id],
  );

  const push = useCallback(
    async (opts: { force?: boolean } = {}) => {
      const ticket = ++op.current;
      if (!useUi.getState().online || useSession.getState().offlineSession) {
        setStatus("local");
        void requestBackgroundSync();
        return;
      }
      setStatus("saving");
      await applyResult(await syncDraft(id, opts), ticket);
    },
    [id, applyResult],
  );

  /** Write the canvas to the device now; push to the server if the content changed. */
  const flush = useCallback(async () => {
    if (readOnly) return;
    const doc = getDoc();
    const full = JSON.stringify(doc);
    const content = contentKey(doc);
    if (lastFull.current === null) {
      // First run: remember what was loaded so opening a workflow doesn't count as an edit.
      lastFull.current = full;
      lastContent.current = content;
      return;
    }
    if (full === lastFull.current) {
      // Edited and changed back (e.g. undo): nothing to save, so show the stored state again.
      const ticket = ++op.current;
      const d = await getDraft(id);
      if (ticket !== op.current) return;
      setStatus(d?.conflict ? "conflict" : d?.error ? "error" : d?.dirty || d?.pendingCreate ? "local" : "saved");
      return;
    }
    const contentChanged = content !== lastContent.current;
    lastFull.current = full;
    lastContent.current = content;
    await updateDraft(id, (cur) =>
      cur ? { ...cur, doc, ...(contentChanged ? { dirty: true, updatedAt: Date.now(), error: null } : {}) } : null,
    );
    if (contentChanged) await push();
  }, [id, readOnly, getDoc, push]);

  /** After the canvas is replaced with a known-saved document (e.g. "use the other version"). */
  const markClean = useCallback((doc: WorkflowDoc) => {
    lastFull.current = JSON.stringify(doc);
    lastContent.current = contentKey(doc);
  }, []);

  const getDocRef = useRef(getDoc);
  useEffect(() => {
    getDocRef.current = getDoc;
  }, [getDoc]);

  // Debounced save after each change.
  const flushRef = useRef(flush);
  useEffect(() => {
    flushRef.current = flush;
  }, [flush]);
  useEffect(() => {
    if (readOnly) return;
    if (lastFull.current === null) {
      void flushRef.current();
      return;
    }
    // Show "Saving…" as soon as there is an unsaved edit, not only once the debounce fires, so the
    // status never claims "Saved" while a change is still waiting. Selection-only changes don't count.
    if (JSON.stringify(getDocRef.current()) !== lastFull.current) {
      op.current++; // any in-flight sync result is now stale for the status
      setStatus("saving");
    }
    const t = setTimeout(() => void flushRef.current(), DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [changeKey, readOnly]);

  // Don't lose the last edit when the tab is hidden, reloaded or closed mid-debounce. IndexedDB
  // writes are async and may not finish during unload, so the pending copy also goes to
  // localStorage synchronously; the loader picks it up next time (see useDraftLoader).
  useEffect(() => {
    if (readOnly) return;
    const onHide = (e: Event) => {
      if (e.type !== "pagehide" && document.visibilityState !== "hidden") return;
      const doc = getDocRef.current();
      if (lastFull.current !== null && JSON.stringify(doc) !== lastFull.current) stashUnsaved(id, doc);
      void flushRef.current().then(() => clearUnsaved(id));
    };
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", onHide);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", onHide);
    };
  }, [id, readOnly]);

  // Push anything left unsynced as soon as a real session and a connection are available.
  useEffect(() => {
    if (readOnly || !online || offlineSession) return;
    void getDraft(id).then((d) => {
      if (d && (d.dirty || d.pendingCreate) && !d.conflict) void push();
    });
  }, [id, online, offlineSession, readOnly, push]);

  // A sync finished elsewhere (reconnect, Background Sync): reflect it.
  useEffect(
    () =>
      onDraftsChanged((wid) => {
        if (wid !== id || readOnly) return;
        void getDraft(id).then((d) => {
          if (!d) return;
          if (d.conflict) {
            setConflict(d.conflict);
            setStatus("conflict");
          } else if (d.error) {
            setError(d.error);
            setStatus("error");
          } else if (!d.dirty && !d.pendingCreate) {
            setStatus((s) => (s === "saving" ? s : "saved"));
          }
        });
      }),
    [id, readOnly],
  );

  const keepMine = useCallback(async () => {
    setConflict(null);
    await push({ force: true });
  }, [push]);

  const acceptTheirs = useCallback(async () => {
    const c = conflict;
    if (!c) return null;
    await updateDraft(id, (cur) =>
      cur ? { ...cur, doc: c.serverDoc, baseRev: c.serverRev, dirty: false, conflict: null, error: null } : null,
    );
    setConflict(null);
    setStatus("saved");
    return c.serverDoc;
  }, [conflict, id]);

  return { status, error, conflict, flush, markClean, keepMine, acceptTheirs, retry: () => void push() };
}
