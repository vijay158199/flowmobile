"use client";

import { useState, type FormEvent } from "react";

import { Button } from "@/components/ui/Button";
import { Sheet } from "@/components/ui/Sheet";
import { TextField } from "@/components/ui/TextField";
import { ApiError, api } from "@/lib/api/client";
import type { Workflow } from "@/lib/api/types";
import { createLocalWorkflow } from "@/lib/offline/db";
import { useSession } from "@/stores/session";
import { useUi } from "@/stores/ui";

export function NameWorkflowSheet({
  open,
  onClose,
  workflow,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  /** Rename this workflow; omit to create a new one. */
  workflow?: Workflow;
  onSaved: (wf: Workflow) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const name = String(new FormData(e.currentTarget).get("name") ?? "");
    setBusy(true);
    setError(null);
    try {
      const session = useSession.getState();
      const offline = !useUi.getState().online || session.offlineSession;
      let wf: Workflow;
      if (workflow) {
        wf = await api<Workflow>(`/api/workflows/${workflow.id}`, { method: "PATCH", body: JSON.stringify({ name }) });
      } else if (offline && session.user) {
        // No connection: start it on this device; it is created on the server when back online.
        const d = await createLocalWorkflow(name.trim(), session.user.id);
        const now = new Date(d.updatedAt).toISOString();
        wf = { id: d.workflowId, name: d.name, description: "", tags: [], is_active: false, node_count: 0, created_at: now, updated_at: now };
      } else {
        // Client-chosen id, so a retried request can't create the workflow twice.
        try {
          wf = await api<Workflow>("/api/workflows", { method: "POST", body: JSON.stringify({ id: crypto.randomUUID(), name }) });
        } catch (err) {
          if (!(err instanceof ApiError && err.status === 0 && session.user)) throw err;
          const d = await createLocalWorkflow(name.trim(), session.user.id);
          const now = new Date(d.updatedAt).toISOString();
          wf = { id: d.workflowId, name: d.name, description: "", tags: [], is_active: false, node_count: 0, created_at: now, updated_at: now };
        }
      }
      onSaved(wf);
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't save. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet open={open} onClose={onClose} title={workflow ? "Rename workflow" : "New workflow"}>
      {open && (
        <form onSubmit={submit} className="flex flex-col gap-4">
          <TextField label="Name" name="name" required maxLength={200} defaultValue={workflow?.name} autoFocus />
          {error && (
            <p role="alert" className="text-sm text-danger">
              {error}
            </p>
          )}
          <Button type="submit" loading={busy}>
            {workflow ? "Save" : "Create workflow"}
          </Button>
        </form>
      )}
    </Sheet>
  );
}

export function DeleteWorkflowSheet({
  workflow,
  onClose,
  onDeleted,
}: {
  workflow: Workflow | null;
  onClose: () => void;
  onDeleted: (id: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function confirm() {
    if (!workflow) return;
    setBusy(true);
    setError(null);
    try {
      await api<void>(`/api/workflows/${workflow.id}`, { method: "DELETE" });
      onDeleted(workflow.id);
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't delete. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet open={workflow !== null} onClose={onClose} title="Delete workflow?">
      <p className="text-sm text-muted">
        &ldquo;{workflow?.name}&rdquo; will be removed from your list. Its past run history is kept.
      </p>
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
      <div className="flex flex-col gap-2">
        <Button variant="danger" onClick={confirm} loading={busy}>
          Delete
        </Button>
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
      </div>
    </Sheet>
  );
}
