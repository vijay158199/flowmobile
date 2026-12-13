"use client";

import { Icon } from "@/components/ui/icons";
import { useUi } from "@/stores/ui";

export function NetworkBanner() {
  const online = useUi((s) => s.online);
  if (online) return null;
  return (
    <div role="status" className="flex items-center gap-2 bg-warning/15 px-5 py-2 text-sm text-text md:px-8">
      <Icon name="offline" size={18} className="shrink-0 text-warning" />
      <span>
        You&apos;re offline. Saved screens still open, but workflows only run on the server, so runs and
        changes wait until you reconnect.
      </span>
    </div>
  );
}
