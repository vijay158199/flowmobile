"use client";

import { useState, type FormEvent } from "react";

import { Button } from "@/components/ui/Button";
import { Sheet } from "@/components/ui/Sheet";
import { TextField } from "@/components/ui/TextField";
import { timeAgo } from "@/lib/format";

export function RenameNodeSheet({
  current,
  taken,
  onClose,
  onRename,
}: {
  /** Current name, or null when closed. */
  current: string | null;
  /** Names of the other nodes (must stay unique). */
  taken: string[];
  onClose: () => void;
  onRename: (name: string) => void;
}) {
  const [error, setError] = useState<string | null>(null);

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const name = String(new FormData(e.currentTarget).get("name") ?? "").trim();
    if (!name) return setError("Enter a name.");
    if (taken.some((t) => t.toLowerCase() === name.toLowerCase())) return setError("Another node already has that name.");
    setError(null);
    onRename(name);
    onClose();
  }

  return (
    <Sheet open={current !== null} onClose={() => { setError(null); onClose(); }} title="Rename node">
      {current !== null && (
        <form onSubmit={submit} className="flex flex-col gap-4">
          <TextField label="Name" name="name" required maxLength={120} defaultValue={current} autoFocus />
          {error && (
            <p role="alert" className="text-sm text-danger">
              {error}
            </p>
          )}
          <Button type="submit">Save</Button>
        </form>
      )}
    </Sheet>
  );
}

export function ConflictSheet({
  open,
  serverNodes,
  myNodes,
  onKeepMine,
  onUseTheirs,
  onClose,
  savedAt,
}: {
  open: boolean;
  serverNodes: number;
  myNodes: number;
  onKeepMine: () => void;
  onUseTheirs: () => void;
  onClose: () => void;
  savedAt?: number;
}) {
  return (
    <Sheet open={open} onClose={onClose} title="This workflow changed somewhere else">
      <p className="text-sm text-muted">
        Someone saved a different version (another device or tab) after you started editing. Choose which version to keep.
        The other one is replaced.
      </p>
      <ul className="flex flex-col gap-1 rounded-xl bg-surface-2 p-3 text-sm">
        <li>
          <strong>Your version:</strong> {myNodes} {myNodes === 1 ? "node" : "nodes"}
          {savedAt ? `, edited ${timeAgo(new Date(savedAt).toISOString())}` : ""}
        </li>
        <li>
          <strong>Other version:</strong> {serverNodes} {serverNodes === 1 ? "node" : "nodes"}
        </li>
      </ul>
      <div className="flex flex-col gap-2">
        <Button onClick={onKeepMine}>Keep my version</Button>
        <Button variant="secondary" onClick={onUseTheirs}>
          Use the other version
        </Button>
      </div>
    </Sheet>
  );
}
