"use client";

import Link from "next/link";
import { useState } from "react";

import { ExecutionRow } from "@/components/executions/ExecutionRow";
import { PageBody, PageHeader } from "@/components/layout/PageHeader";
import { InstallCard } from "@/components/pwa/InstallCard";
import { SystemStatus } from "@/components/SystemStatus";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { QueryState } from "@/components/ui/QueryState";
import { WorkflowRow } from "@/components/workflows/WorkflowRow";
import { NameWorkflowSheet } from "@/components/workflows/WorkflowSheets";
import { editorHref } from "@/lib/workflow/routes";
import { useApi } from "@/lib/api/useApi";
import type { Dashboard } from "@/lib/api/types";
import { useSession } from "@/stores/session";
import { useRouter } from "next/navigation";

export default function HomePage() {
  const router = useRouter();
  const user = useSession((s) => s.user);
  const { data, error, loading, reload } = useApi<Dashboard>("/api/dashboard");
  const [creating, setCreating] = useState(false);
  const canWrite = ["owner", "editor"].includes(user?.workspaces[0]?.role ?? "");

  const failed = data?.executions_by_status_7d.failed ?? 0;
  const stats = data
    ? [
        { label: "Workflows", value: data.workflows, href: "/workflows" },
        { label: "Active", value: data.active_workflows, href: "/workflows" },
        { label: "Runs, last 7 days", value: data.executions_7d, href: "/executions" },
        { label: "Failed, last 7 days", value: failed, href: "/executions?status=failed", alert: failed > 0 },
      ]
    : [];

  return (
    <>
      <PageHeader title={`Hi, ${user?.display_name ?? ""}`} subtitle={user?.workspaces[0]?.name} />
      <PageBody>
        <InstallCard />
        <QueryState loading={loading} error={error} reload={reload}>
          <section aria-label="Summary" className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {stats.map((s) => (
              <Link key={s.label} href={s.href} className="rounded-2xl border border-border bg-surface p-4 transition-colors hover:bg-surface-2">
                <p className={`text-2xl font-bold ${s.alert ? "text-danger" : ""}`}>{s.value}</p>
                <p className="text-xs text-muted">{s.label}</p>
              </Link>
            ))}
          </section>

          {canWrite && (
            <Button onClick={() => setCreating(true)}>New workflow</Button>
          )}

          <Card>
            <div className="mb-2 flex items-center justify-between">
              <h2 className="font-semibold">Recent workflows</h2>
              <Link href="/workflows" className="flex min-h-11 items-center px-2 text-sm font-medium text-primary">See all</Link>
            </div>
            {data?.recent_workflows.length ? (
              <ul className="flex flex-col gap-2">
                {data.recent_workflows.map((w) => <WorkflowRow key={w.id} workflow={w} />)}
              </ul>
            ) : (
              <p className="text-sm text-muted">No workflows yet.{canWrite && " Create your first one above."}</p>
            )}
          </Card>

          <Card>
            <div className="mb-2 flex items-center justify-between">
              <h2 className="font-semibold">Recent runs</h2>
              <Link href="/executions" className="flex min-h-11 items-center px-2 text-sm font-medium text-primary">See all</Link>
            </div>
            {data?.recent_executions.length ? (
              <ul className="flex flex-col gap-2">
                {data.recent_executions.map((e) => <ExecutionRow key={e.id} execution={e} />)}
              </ul>
            ) : (
              <p className="text-sm text-muted">No runs yet. Runs appear here once the execution engine ships in Phase 6.</p>
            )}
          </Card>
        </QueryState>
        <SystemStatus />
      </PageBody>
      <NameWorkflowSheet
        open={creating}
        onClose={() => setCreating(false)}
        onSaved={(wf) => router.push(editorHref(wf.id))}
      />
    </>
  );
}
