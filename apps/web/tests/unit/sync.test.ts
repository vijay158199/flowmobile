import "fake-indexeddb/auto";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { setAccessToken } from "@/lib/api/client";
import { clearSyncedDrafts, createLocalWorkflow, getDraft, listDrafts, putDraft, updateDraft } from "@/lib/offline/db";
import { syncAll, syncDraft } from "@/lib/offline/sync";
import { emptyDoc } from "@/lib/workflow/types";

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

describe("offline drafts", () => {
  const fetchMock = vi.fn();
  beforeEach(async () => {
    vi.stubGlobal("fetch", fetchMock);
    setAccessToken("t");
    for (const d of await listDrafts("u1")) await updateDraft(d.workflowId, (c) => (c ? { ...c, dirty: false, pendingCreate: false } : null));
    await clearSyncedDrafts();
  });
  afterEach(() => {
    fetchMock.mockReset();
    vi.unstubAllGlobals();
  });

  it("creates an offline workflow on the server, then saves its draft", async () => {
    const d = await createLocalWorkflow("Offline flow", "u1");
    fetchMock.mockResolvedValueOnce(json(201, { id: d.workflowId })).mockResolvedValueOnce(json(200, { draft: d.doc, draft_rev: 1 }));

    expect(await syncDraft(d.workflowId)).toBe("synced");
    const [create, put] = fetchMock.mock.calls;
    expect(create[0]).toBe("/api/workflows");
    expect(JSON.parse(create[1].body)).toEqual({ id: d.workflowId, name: "Offline flow" });
    expect(put[0]).toBe(`/api/workflows/${d.workflowId}/draft`);
    expect(JSON.parse(put[1].body)).toMatchObject({ base_rev: 0, force: false });
    expect(await getDraft(d.workflowId)).toMatchObject({ pendingCreate: false, dirty: false, baseRev: 1 });
  });

  it("records a conflict instead of overwriting the server copy", async () => {
    await putDraft({ workflowId: "w2", userId: "u1", name: "W", doc: emptyDoc("W"), baseRev: 3, dirty: true, pendingCreate: false, updatedAt: 1 });
    const serverDoc = { ...emptyDoc("W"), nodes: [{ id: "n_x", type: "trigger.manual", name: "Manual" }] };
    fetchMock.mockResolvedValueOnce(json(409, { detail: "changed", server_rev: 5, server_draft: serverDoc }));

    expect(await syncDraft("w2")).toBe("conflict");
    const d = await getDraft("w2");
    expect(d?.conflict).toEqual({ serverRev: 5, serverDoc });
    expect(d?.dirty).toBe(true);
    // Won't retry until the user picks a version...
    expect(await syncDraft("w2")).toBe("conflict");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    // ...and "keep mine" forces the save.
    fetchMock.mockResolvedValueOnce(json(200, { draft: d!.doc, draft_rev: 6 }));
    expect(await syncDraft("w2", { force: true })).toBe("synced");
    expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toMatchObject({ base_rev: 3, force: true });
    expect(await getDraft("w2")).toMatchObject({ conflict: null, dirty: false, baseRev: 6 });
  });

  it("keeps the draft for later when the network is down", async () => {
    await putDraft({ workflowId: "w3", userId: "u1", name: "W", doc: emptyDoc("W"), baseRev: 0, dirty: true, pendingCreate: false, updatedAt: 1 });
    fetchMock.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    expect(await syncDraft("w3")).toBe("offline");
    expect(await getDraft("w3")).toMatchObject({ dirty: true });
    expect((await getDraft("w3"))?.error).toBeFalsy();
  });

  it("stores validation errors for the user", async () => {
    await putDraft({ workflowId: "w4", userId: "u1", name: "W", doc: emptyDoc("W"), baseRev: 0, dirty: true, pendingCreate: false, updatedAt: 1 });
    fetchMock.mockResolvedValueOnce(json(422, { detail: "Node names must be unique" }));
    expect(await syncDraft("w4")).toBe("error");
    expect((await getDraft("w4"))?.error).toBe("Node names must be unique");
  });

  it("only syncs the signed-in user's drafts, and sign-out keeps unsynced work", async () => {
    await putDraft({ workflowId: "mine", userId: "u1", name: "A", doc: emptyDoc(), baseRev: 0, dirty: true, pendingCreate: false, updatedAt: 1 });
    await putDraft({ workflowId: "theirs", userId: "u2", name: "B", doc: emptyDoc(), baseRev: 0, dirty: true, pendingCreate: false, updatedAt: 1 });
    await putDraft({ workflowId: "synced", userId: "u1", name: "C", doc: emptyDoc(), baseRev: 2, dirty: false, pendingCreate: false, updatedAt: 1 });
    fetchMock.mockResolvedValue(json(200, { draft: emptyDoc(), draft_rev: 1 }));
    await syncAll("u1");
    expect(fetchMock.mock.calls.map((c) => c[0])).toEqual(["/api/workflows/mine/draft"]);

    await putDraft({ workflowId: "mine", userId: "u1", name: "A", doc: emptyDoc(), baseRev: 1, dirty: true, pendingCreate: false, updatedAt: 2 });
    await clearSyncedDrafts();
    expect(await getDraft("synced")).toBeUndefined();
    expect(await getDraft("mine")).toBeDefined();
    expect(await getDraft("theirs")).toBeDefined();
  });
});
