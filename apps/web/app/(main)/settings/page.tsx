"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { useSession } from "@/stores/session";

export default function SettingsPage() {
  const router = useRouter();
  const user = useSession((s) => s.user);
  const logout = useSession((s) => s.logout);
  const [busy, setBusy] = useState(false);

  async function signOut() {
    setBusy(true);
    try {
      await logout();
    } finally {
      router.replace("/login");
    }
  }

  return (
    <>
      <PageHeader title="Settings" />
      <main className="mx-auto flex w-full max-w-3xl flex-col gap-4 p-5 md:p-8">
        <Card>
          <h2 className="font-semibold">Account</h2>
          <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
            <dt className="text-muted">Name</dt>
            <dd>{user?.display_name}</dd>
            <dt className="text-muted">Email</dt>
            <dd className="break-all">{user?.email}</dd>
          </dl>
        </Card>
        <Button variant="danger" onClick={() => void signOut()} loading={busy}>
          Sign out
        </Button>
      </main>
    </>
  );
}
