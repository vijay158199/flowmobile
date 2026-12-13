import type { Metadata } from "next";

import { PageBody, PageHeader } from "@/components/layout/PageHeader";
import { INTEGRATIONS } from "@/lib/catalog";

export const metadata: Metadata = { title: "Integrations" };

const GROUPS = [...new Set(INTEGRATIONS.map((i) => i.group))];

export default function IntegrationsPage() {
  return (
    <>
      <PageHeader title="Integrations" subtitle="Apps and services workflows can use" />
      <PageBody>
        <p className="text-sm text-muted">
          Each integration connects with a credential you save once. None are connected yet; each one
          opens in the phase shown.
        </p>
        {GROUPS.map((g) => (
          <section key={g} aria-label={g}>
            <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-muted">{g}</h2>
            <ul className="grid gap-2 sm:grid-cols-2">
              {INTEGRATIONS.filter((i) => i.group === g).map((i) => (
                <li key={i.name} className="flex min-h-16 items-center gap-3 rounded-2xl border border-border bg-surface px-4 py-3">
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold">{i.name}</span>
                    <span className="block text-xs text-muted">{i.credential}</span>
                  </span>
                  <span className="rounded-full bg-surface-2 px-2.5 py-1 text-xs font-medium text-muted">Phase {i.phase}</span>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </PageBody>
    </>
  );
}
