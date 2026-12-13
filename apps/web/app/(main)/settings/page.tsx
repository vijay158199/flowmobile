"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { PageBody, PageHeader } from "@/components/layout/PageHeader";
import { InstallCard } from "@/components/pwa/InstallCard";
import { ThemePicker } from "@/components/settings/ThemePicker";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { useSession } from "@/stores/session";
import { useUi } from "@/stores/ui";

export default function SettingsPage() {
  const router = useRouter();
  const user = useSession((s) => s.user);
  const logout = useSession((s) => s.logout);
  const installed = useUi((s) => s.installed);
  const updateReady = useUi((s) => s.updateReady);
  const toast = useUi((s) => s.toast);
  const [busy, setBusy] = useState(false);
  const [checking, setChecking] = useState(false);

  async function signOut() {
    setBusy(true);
    try {
      await logout();
    } finally {
      router.replace("/login");
    }
  }

  async function checkForUpdate() {
    const reg = await navigator.serviceWorker?.getRegistration();
    if (!reg) {
      toast({ message: "Updates are handled by the browser in this mode." });
      return;
    }
    setChecking(true);
    try {
      await reg.update();
      if (!reg.installing && !reg.waiting) toast({ message: "You're on the latest version." });
    } finally {
      setChecking(false);
    }
  }

  return (
    <>
      <PageHeader title="Settings" />
      <PageBody>
        <Card className="flex flex-col gap-3">
          <h2 className="font-semibold">Appearance</h2>
          <ThemePicker />
        </Card>

        <InstallCard compact />

        <Card className="flex flex-col gap-3">
          <h2 className="font-semibold">App</h2>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
            <dt className="text-muted">Installed</dt>
            <dd>{installed ? "Yes, running as an app" : "No, running in the browser"}</dd>
          </dl>
          {updateReady ? (
            <Button onClick={updateReady}>Reload to update</Button>
          ) : (
            <Button variant="secondary" onClick={() => void checkForUpdate()} loading={checking}>
              Check for updates
            </Button>
          )}
        </Card>

        <Card>
          <h2 className="font-semibold">Account</h2>
          <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
            <dt className="text-muted">Name</dt>
            <dd>{user?.display_name}</dd>
            <dt className="text-muted">Email</dt>
            <dd className="break-all">{user?.email}</dd>
            <dt className="text-muted">Workspace</dt>
            <dd>{user?.workspaces[0]?.name}</dd>
          </dl>
        </Card>
        <Button variant="danger" onClick={() => void signOut()} loading={busy}>
          Sign out
        </Button>
      </PageBody>
    </>
  );
}
