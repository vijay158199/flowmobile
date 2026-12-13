"use client";

import { PageBody, PageHeader } from "@/components/layout/PageHeader";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { QueryState } from "@/components/ui/QueryState";
import { useApi } from "@/lib/api/useApi";
import type { Credential, Page } from "@/lib/api/types";
import { timeAgo } from "@/lib/format";

export default function CredentialsPage() {
  const { data, error, loading, reload } = useApi<Page<Credential>>("/api/credentials");
  return (
    <>
      <PageHeader title="Credentials" />
      <PageBody>
        <Card className="text-sm text-muted">
          Keys and sign-ins are encrypted on the server and only used there while a workflow runs. This
          app never receives them, so they can&apos;t leak from your phone.
        </Card>
        <QueryState loading={loading} error={error} reload={reload}>
          {data?.items.length ? (
            <ul className="flex flex-col gap-2">
              {data.items.map((c) => (
                <li key={c.id} className="rounded-2xl border border-border bg-surface px-4 py-3">
                  <p className="font-semibold">{c.name}</p>
                  <p className="text-xs text-muted">
                    {c.type} · {c.last_used_at ? `last used ${timeAgo(c.last_used_at)}` : "never used"}
                  </p>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState icon="credentials" title="No credentials saved">
              Adding API keys arrives with the AI integrations in Phase 8.
            </EmptyState>
          )}
        </QueryState>
      </PageBody>
    </>
  );
}
