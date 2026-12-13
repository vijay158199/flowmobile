"use client";

import { PageBody, PageHeader } from "@/components/layout/PageHeader";
import { EmptyState } from "@/components/ui/EmptyState";
import { QueryState } from "@/components/ui/QueryState";
import { useApi } from "@/lib/api/useApi";
import type { Agent, Page } from "@/lib/api/types";
import { timeAgo } from "@/lib/format";

export default function AgentsPage() {
  const { data, error, loading, reload } = useApi<Page<Agent>>("/api/agents");
  return (
    <>
      <PageHeader title="AI Agents" />
      <PageBody>
        <QueryState loading={loading} error={error} reload={reload}>
          {data?.items.length ? (
            <ul className="flex flex-col gap-2">
              {data.items.map((a) => (
                <li key={a.id} className="rounded-2xl border border-border bg-surface px-4 py-3">
                  <p className="font-semibold">{a.name}</p>
                  <p className="text-xs text-muted">
                    {[a.model.provider, a.model.name].filter(Boolean).join(" · ")} · up to {a.max_iterations} steps · edited {timeAgo(a.updated_at)}
                  </p>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState icon="agents" title="No agents yet">
              Agents combine instructions, a model, tools, memory and a knowledge base. You&apos;ll build them
              here in Phase 9, after AI models connect in Phase 8.
            </EmptyState>
          )}
        </QueryState>
      </PageBody>
    </>
  );
}
