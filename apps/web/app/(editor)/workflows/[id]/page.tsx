"use client";

import Link from "next/link";
import { useParams } from "next/navigation";

import { Card } from "@/components/ui/Card";
import { Icon } from "@/components/ui/icons";
import { QueryState } from "@/components/ui/QueryState";
import { useApi } from "@/lib/api/useApi";
import type { Workflow } from "@/lib/api/types";
import { timeAgo } from "@/lib/format";

export default function WorkflowBuilderPage() {
  const { id } = useParams<{ id: string }>();
  const { data, error, loading, reload } = useApi<Workflow>(`/api/workflows/${id}`);

  return (
    <>
      <header className="flex items-center gap-2 border-b border-border bg-surface px-2 pb-2 pt-[calc(env(safe-area-inset-top)+0.5rem)]">
        <Link href="/workflows" aria-label="Back to workflows" className="flex h-11 w-11 items-center justify-center rounded-full hover:bg-surface-2">
          <Icon name="back" />
        </Link>
        <h1 className="min-w-0 flex-1 truncate text-lg font-semibold">{data?.name ?? "Workflow"}</h1>
      </header>
      <main className="flex flex-1 flex-col items-center justify-center bg-[radial-gradient(var(--border)_1px,transparent_1px)] p-5 [background-size:20px_20px]">
        <div className="w-full max-w-md">
          <QueryState loading={loading} error={error} reload={reload}>
            {data && (
              <Card className="flex flex-col gap-2 text-center">
                <h2 className="font-semibold">Canvas coming in Phase 3</h2>
                <p className="text-sm text-muted">
                  This full-screen space becomes the workflow canvas: drag nodes, pinch to zoom and connect
                  steps with your finger.
                </p>
                <p className="text-xs text-muted">
                  {data.node_count} nodes · created {timeAgo(data.created_at)}
                </p>
              </Card>
            )}
          </QueryState>
        </div>
      </main>
    </>
  );
}
