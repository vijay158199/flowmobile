"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense } from "react";

import { ExecutionRow } from "@/components/executions/ExecutionRow";
import { PageBody, PageHeader } from "@/components/layout/PageHeader";
import { EmptyState } from "@/components/ui/EmptyState";
import { QueryState } from "@/components/ui/QueryState";
import { STATUS_LABELS } from "@/components/ui/StatusBadge";
import { useApi } from "@/lib/api/useApi";
import type { Execution, ExecutionStatus, Page } from "@/lib/api/types";

const FILTERS: (ExecutionStatus | "all")[] = ["all", "running", "succeeded", "failed", "cancelled"];

function Executions() {
  const router = useRouter();
  const params = useSearchParams();
  const raw = params.get("status");
  const status = raw && raw in STATUS_LABELS ? (raw as ExecutionStatus) : null;
  const { data, error, loading, reload } = useApi<Page<Execution>>(
    `/api/executions?limit=100${status ? `&status=${status}` : ""}`,
  );

  return (
    <>
      <PageHeader title="Execution History" subtitle={data ? `${data.total} runs` : undefined} />
      <PageBody>
        <div role="group" aria-label="Filter by status" className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-1 md:mx-0 md:px-0">
          {FILTERS.map((f) => {
            const active = (f === "all" && !status) || f === status;
            return (
              <button
                key={f}
                aria-pressed={active}
                onClick={() => router.replace(f === "all" ? "/executions" : `/executions?status=${f}`)}
                className={`min-h-10 shrink-0 rounded-full border px-4 text-sm font-medium ${active ? "border-primary bg-primary text-primary-contrast" : "border-border bg-surface text-text"}`}
              >
                {f === "all" ? "All" : STATUS_LABELS[f]}
              </button>
            );
          })}
        </div>
        <QueryState loading={loading} error={error} reload={reload}>
          {data?.items.length ? (
            <ul className="flex flex-col gap-2">
              {data.items.map((e) => <ExecutionRow key={e.id} execution={e} />)}
            </ul>
          ) : (
            <EmptyState icon="executions" title={status ? `No ${STATUS_LABELS[status].toLowerCase()} runs` : "No runs yet"}>
              Every run of every workflow is recorded here with its status and timing. Runs start once
              the execution engine ships in Phase 6.
            </EmptyState>
          )}
        </QueryState>
      </PageBody>
    </>
  );
}

export default function ExecutionsPage() {
  return (
    <Suspense>
      <Executions />
    </Suspense>
  );
}
