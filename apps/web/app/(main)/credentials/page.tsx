"use client";

import { useState } from "react";

import { CredentialFormSheet } from "@/components/credentials/CredentialForm";
import { PageBody, PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { Icon } from "@/components/ui/icons";
import { QueryState } from "@/components/ui/QueryState";
import { Sheet } from "@/components/ui/Sheet";
import { ApiError, api } from "@/lib/api/client";
import type { Credential, CredentialDetail, Page } from "@/lib/api/types";
import { useApi } from "@/lib/api/useApi";
import { timeAgo } from "@/lib/format";
import { useRegistry } from "@/lib/nodes/registry";
import { useSession } from "@/stores/session";
import { useUi } from "@/stores/ui";

export default function CredentialsPage() {
  const { data, error, loading, reload } = useApi<Page<Credential>>("/api/credentials?limit=200");
  const typeName = useRegistry((s) => s.registry.credentialTypeById);
  const role = useSession((s) => s.user?.workspaces[0]?.role);
  const canWrite = role === "owner" || role === "editor";
  const toast = useUi((s) => s.toast);
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<CredentialDetail | null>(null);
  const [deleting, setDeleting] = useState<Credential | null>(null);
  const [busy, setBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const openEdit = async (c: Credential) => {
    try {
      setEditing(await api<CredentialDetail>(`/api/credentials/${c.id}`));
    } catch (e) {
      toast({ message: e instanceof ApiError ? e.message : "Couldn't open that credential." });
    }
  };

  const remove = async () => {
    if (!deleting) return;
    setBusy(true);
    setDeleteError(null);
    try {
      await api<void>(`/api/credentials/${deleting.id}`, { method: "DELETE" });
      setDeleting(null);
      reload();
      toast({ message: "Credential deleted" });
    } catch (e) {
      setDeleteError(e instanceof ApiError ? e.message : "Couldn't delete. Try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <PageHeader
        title="Credentials"
        subtitle={data ? `${data.total} saved` : undefined}
        action={
          canWrite && (
            <button
              onClick={() => setAdding(true)}
              aria-label="Add credential"
              className="flex h-11 items-center gap-1 rounded-full bg-primary px-4 font-semibold text-primary-contrast"
            >
              <Icon name="plus" size={20} />
              <span className="hidden sm:inline">Add</span>
            </button>
          )
        }
      />
      <PageBody>
        <Card className="text-sm text-muted">
          Keys and passwords are encrypted on the server and only used there while a workflow runs. Once saved,
          they are never sent back to this app, so they can&apos;t leak from your phone.
        </Card>
        <QueryState loading={loading && !data} error={error} reload={reload}>
          {data?.items.length ? (
            <ul className="flex flex-col gap-2">
              {data.items.map((c) => (
                <li key={c.id} className="flex items-center gap-1 rounded-2xl border border-border bg-surface pr-1">
                  <button
                    type="button"
                    disabled={!canWrite}
                    onClick={() => void openEdit(c)}
                    className="min-h-16 min-w-0 flex-1 px-4 py-3 text-left"
                  >
                    <span className="block truncate font-semibold">{c.name}</span>
                    <span className="block truncate text-xs text-muted">
                      {typeName[c.type]?.name ?? c.type} ·{" "}
                      {c.last_used_at ? `last used ${timeAgo(c.last_used_at)}` : "not used yet"}
                    </span>
                  </button>
                  {canWrite && (
                    <button
                      type="button"
                      aria-label={`Delete ${c.name}`}
                      onClick={() => setDeleting(c)}
                      className="flex h-11 w-11 items-center justify-center rounded-full text-muted hover:bg-surface-2 hover:text-danger"
                    >
                      <Icon name="trash" size={20} />
                    </button>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState
              icon="credentials"
              title="No credentials saved"
              action={canWrite && <Button onClick={() => setAdding(true)}>Add a credential</Button>}
            >
              Save an API key, bot token or database login once, then pick it in any node that needs it.
            </EmptyState>
          )}
        </QueryState>
      </PageBody>
      <CredentialFormSheet
        open={adding || editing !== null}
        editing={editing}
        onClose={() => {
          setAdding(false);
          setEditing(null);
        }}
        onSaved={(c) => {
          reload();
          toast({ message: editing ? "Credential updated" : `Saved “${c.name}”` });
        }}
      />
      <Sheet open={deleting !== null} onClose={() => setDeleting(null)} title="Delete credential?">
        <p className="text-sm text-muted">
          &ldquo;{deleting?.name}&rdquo; is deleted from the server. Nodes that use it will need another credential
          before they can run.
        </p>
        {deleteError && (
          <p role="alert" className="text-sm text-danger">
            {deleteError}
          </p>
        )}
        <div className="flex flex-col gap-2">
          <Button variant="danger" onClick={remove} loading={busy}>
            Delete
          </Button>
          <Button variant="secondary" onClick={() => setDeleting(null)}>
            Cancel
          </Button>
        </div>
      </Sheet>
    </>
  );
}
