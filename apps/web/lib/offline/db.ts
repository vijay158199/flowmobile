/**
 * Device-side draft store (IndexedDB). Holds workflows being edited so the canvas works offline
 * and nothing is lost if the tab closes before the server has the latest copy.
 *
 * The service worker reads the same database (scripts/sw.template.js) to sync in the background,
 * so the database name, store name and record shape are a contract: change both together.
 */
import { emptyDoc, type WorkflowDoc } from "@/lib/workflow/types";

export const DB_NAME = "flowmobile";
export const DB_VERSION = 1;
export const DRAFTS = "drafts";

export interface LocalDraft {
  workflowId: string;
  /** Which signed-in user owns this copy, so a shared device never syncs one user's draft as another. */
  userId: string;
  name: string;
  doc: WorkflowDoc;
  /** Server draft_rev this copy is based on (0 for a workflow created on this device). */
  baseRev: number;
  /** Local edits the server doesn't have yet. */
  dirty: boolean;
  /** Workflow was created offline and doesn't exist on the server yet. */
  pendingCreate: boolean;
  /** Milliseconds since epoch of the last local change. */
  updatedAt: number;
  /** Set when the server copy changed underneath us; the user must choose a version. */
  conflict?: { serverRev: number; serverDoc: WorkflowDoc } | null;
  /** Last sync error that needs the user's attention (validation, permission). */
  error?: string | null;
}

let dbPromise: Promise<IDBDatabase> | null = null;

export function openDb(): Promise<IDBDatabase> {
  if (typeof indexedDB === "undefined") return Promise.reject(new Error("IndexedDB is not available"));
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(DRAFTS)) {
          const store = db.createObjectStore(DRAFTS, { keyPath: "workflowId" });
          store.createIndex("userId", "userId");
        }
      };
      req.onsuccess = () => {
        const db = req.result;
        // Another tab upgraded the schema: let it, and reopen on next use.
        db.onversionchange = () => {
          db.close();
          dbPromise = null;
        };
        resolve(db);
      };
      req.onerror = () => {
        dbPromise = null;
        reject(req.error);
      };
    });
  }
  return dbPromise;
}

function done<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function getDraft(workflowId: string): Promise<LocalDraft | undefined> {
  const db = await openDb();
  return done(db.transaction(DRAFTS).objectStore(DRAFTS).get(workflowId) as IDBRequest<LocalDraft | undefined>);
}

export async function putDraft(draft: LocalDraft): Promise<void> {
  const db = await openDb();
  await done(db.transaction(DRAFTS, "readwrite").objectStore(DRAFTS).put(draft));
}

/**
 * Read-modify-write in one transaction, so a sync finishing and a new local edit can't overwrite
 * each other. `fn` returns the new record, or null to leave it unchanged.
 */
export async function updateDraft(
  workflowId: string,
  fn: (current: LocalDraft | undefined) => LocalDraft | null,
): Promise<LocalDraft | undefined> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(DRAFTS, "readwrite");
    const store = tx.objectStore(DRAFTS);
    let result: LocalDraft | undefined;
    const get = store.get(workflowId) as IDBRequest<LocalDraft | undefined>;
    get.onsuccess = () => {
      const next = fn(get.result);
      result = next ?? get.result;
      if (next) store.put(next);
    };
    tx.oncomplete = () => resolve(result);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

export async function deleteDraft(workflowId: string): Promise<void> {
  const db = await openDb();
  await done(db.transaction(DRAFTS, "readwrite").objectStore(DRAFTS).delete(workflowId));
}

export async function listDrafts(userId: string): Promise<LocalDraft[]> {
  const db = await openDb();
  const all = await done(
    db.transaction(DRAFTS).objectStore(DRAFTS).index("userId").getAll(userId) as IDBRequest<LocalDraft[]>,
  );
  return all.sort((a, b) => b.updatedAt - a.updatedAt);
}

/**
 * Called on sign-out: drop every copy the server already has. Unsynced edits are kept (still keyed
 * to their owner and never shown to or synced as another user) so signing out can't destroy work.
 */
export async function clearSyncedDrafts(): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(DRAFTS, "readwrite");
    const req = tx.objectStore(DRAFTS).openCursor();
    req.onsuccess = () => {
      const cur = req.result;
      if (!cur) return;
      const d = cur.value as LocalDraft;
      if (!d.dirty && !d.pendingCreate) cur.delete();
      cur.continue();
    };
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

/** Start a workflow on this device while offline. It is created on the server on the next sync. */
export async function createLocalWorkflow(name: string, userId: string): Promise<LocalDraft> {
  const draft: LocalDraft = {
    workflowId: crypto.randomUUID(),
    userId,
    name,
    doc: emptyDoc(name),
    baseRev: 0,
    dirty: true,
    pendingCreate: true,
    updatedAt: Date.now(),
    conflict: null,
    error: null,
  };
  await putDraft(draft);
  return draft;
}
