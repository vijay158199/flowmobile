"use client";

import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Icon } from "@/components/ui/icons";
import { useUi } from "@/stores/ui";

/** Shown only when the browser has offered installation and the app isn't installed yet. */
export function InstallCard({ compact = false }: { compact?: boolean }) {
  const canInstall = useUi((s) => s.installEvent !== null && !s.installed);
  const promptInstall = useUi((s) => s.promptInstall);
  if (!canInstall) return null;
  return (
    <Card className="flex items-center gap-3">
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-contrast">
        <Icon name="download" size={22} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="font-semibold">Install FlowMobile</p>
        {!compact && <p className="text-sm text-muted">Open it from your home screen, full screen, like an app.</p>}
      </div>
      <div className="w-28">
        <Button onClick={() => void promptInstall()}>Install</Button>
      </div>
    </Card>
  );
}
