"use client";

import { PageBody, PageHeader } from "@/components/layout/PageHeader";
import { Card } from "@/components/ui/Card";
import { QueryState } from "@/components/ui/QueryState";
import { useApi } from "@/lib/api/useApi";
import type { Page, Template } from "@/lib/api/types";
import { PLANNED_TEMPLATES } from "@/lib/catalog";

export default function TemplatesPage() {
  const { data, error, loading, reload } = useApi<Page<Template>>("/api/templates");
  return (
    <>
      <PageHeader title="Templates" />
      <PageBody>
        <QueryState loading={loading} error={error} reload={reload}>
          {data?.items.length ? (
            <ul className="grid gap-3 sm:grid-cols-2">
              {data.items.map((t) => (
                <li key={t.id} className="rounded-2xl border border-border bg-surface p-4">
                  <p className="text-xs font-semibold uppercase text-muted">{t.category}</p>
                  <p className="font-semibold">{t.name}</p>
                  <p className="mt-1 text-sm text-muted">{t.description}</p>
                </li>
              ))}
            </ul>
          ) : (
            <Card>
              <h2 className="font-semibold">Coming in Phase 10</h2>
              <p className="mt-1 text-sm text-muted">
                These templates need the AI and app integrations, so they&apos;re added once those work end to end:
              </p>
              <ul className="mt-3 grid gap-2 sm:grid-cols-2">
                {PLANNED_TEMPLATES.map((name) => (
                  <li key={name} className="rounded-xl bg-surface-2 px-3 py-2.5 text-sm">{name}</li>
                ))}
              </ul>
            </Card>
          )}
        </QueryState>
      </PageBody>
    </>
  );
}
