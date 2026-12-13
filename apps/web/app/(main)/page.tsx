"use client";

import { SystemStatus } from "@/components/SystemStatus";
import { PageHeader } from "@/components/layout/PageHeader";
import { Card } from "@/components/ui/Card";
import { useSession } from "@/stores/session";

export default function HomePage() {
  const user = useSession((s) => s.user);
  const workspace = user?.workspaces[0];
  return (
    <>
      <PageHeader title={`Hi, ${user?.display_name ?? ""}`} subtitle={workspace?.name} />
      <main className="mx-auto flex w-full max-w-3xl flex-col gap-4 p-5 md:p-8">
        <Card>
          <h2 className="font-semibold">Your workspace</h2>
          <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
            <dt className="text-muted">Name</dt>
            <dd>{workspace?.name}</dd>
            <dt className="text-muted">Your role</dt>
            <dd className="capitalize">{workspace?.role}</dd>
          </dl>
        </Card>
        <SystemStatus />
      </main>
    </>
  );
}
