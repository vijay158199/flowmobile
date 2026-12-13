"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { PageBody, PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { Icon } from "@/components/ui/icons";
import { QueryState } from "@/components/ui/QueryState";
import { DeviceDrafts } from "@/components/workflows/DeviceDrafts";
import { WorkflowRow } from "@/components/workflows/WorkflowRow";
import { DeleteWorkflowSheet, NameWorkflowSheet } from "@/components/workflows/WorkflowSheets";
import { useApi } from "@/lib/api/useApi";
import type { Page, Workflow } from "@/lib/api/types";
import { editorHref } from "@/lib/workflow/routes";
import { useSession } from "@/stores/session";
import { useUi } from "@/stores/ui";

export default function WorkflowsPage() {
  const role = useSession((s) => s.user?.workspaces[0]?.role);
  const canWrite = role === "owner" || role === "editor";
  const toast = useUi((s) => s.toast);
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [debounced, setDebounced] = useState("");
  const [creating, setCreating] = useState(false);
  const [renaming, setRenaming] = useState<Workflow | null>(null);
  const [deleting, setDeleting] = useState<Workflow | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setDebounced(query.trim()), 250);
    return () => clearTimeout(t);
  }, [query]);

  const path = `/api/workflows?limit=200${debounced ? `&q=${encodeURIComponent(debounced)}` : ""}`;
  const { data, error, loading, reload, setData } = useApi<Page<Workflow>>(path);

  const upsert = (wf: Workflow) =>
    setData((prev) => {
      const items = prev?.items ?? [];
      const exists = items.some((w) => w.id === wf.id);
      return {
        items: exists ? items.map((w) => (w.id === wf.id ? wf : w)) : [wf, ...items],
        total: (prev?.total ?? 0) + (exists ? 0 : 1),
      };
    });

  return (
    <>
      <PageHeader
        title="My Workflows"
        subtitle={data ? `${data.total} ${data.total === 1 ? "workflow" : "workflows"}` : undefined}
        action={
          canWrite && (
            <button
              onClick={() => setCreating(true)}
              aria-label="New workflow"
              className="flex h-11 items-center gap-1 rounded-full bg-primary px-4 font-semibold text-primary-contrast"
            >
              <Icon name="plus" size={20} />
              <span className="hidden sm:inline">New</span>
            </button>
          )
        }
      />
      <PageBody>
        <label className="flex min-h-12 items-center gap-2 rounded-xl border border-border bg-surface px-3 focus-within:border-primary">
          <Icon name="search" size={20} className="text-muted" />
          <span className="sr-only">Search workflows</span>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search workflows"
            className="h-12 flex-1 bg-transparent text-base outline-none"
          />
        </label>
        <DeviceDrafts />
        <QueryState loading={loading && !data} error={error} reload={reload}>
          {data?.items.length ? (
            <ul className="flex flex-col gap-2">
              {data.items.map((w) => (
                <WorkflowRow
                  key={w.id}
                  workflow={w}
                  onRename={canWrite ? setRenaming : undefined}
                  onDelete={canWrite ? setDeleting : undefined}
                />
              ))}
            </ul>
          ) : debounced ? (
            <p className="py-8 text-center text-sm text-muted">No workflows match &ldquo;{debounced}&rdquo;.</p>
          ) : (
            <EmptyState
              icon="workflows"
              title="No workflows yet"
              action={canWrite && <Button onClick={() => setCreating(true)}>Create your first workflow</Button>}
            >
              A workflow starts with a trigger and passes data through nodes. Build one on the canvas:
              it works offline too.
            </EmptyState>
          )}
        </QueryState>
      </PageBody>
      <NameWorkflowSheet open={creating} onClose={() => setCreating(false)} onSaved={(wf) => router.push(editorHref(wf.id))} />
      <NameWorkflowSheet open={renaming !== null} workflow={renaming ?? undefined} onClose={() => setRenaming(null)} onSaved={(wf) => { upsert(wf); toast({ message: "Renamed" }); }} />
      <DeleteWorkflowSheet
        workflow={deleting}
        onClose={() => setDeleting(null)}
        onDeleted={(id) => {
          setData((prev) => prev && { items: prev.items.filter((w) => w.id !== id), total: prev.total - 1 });
          toast({ message: "Workflow deleted" });
        }}
      />
    </>
  );
}
