"use client";

import { useEffect } from "react";

import { api } from "@/lib/api/client";
import { refreshRegistry } from "@/lib/nodes/registry";
import type { Registry } from "@/lib/nodes/types";
import { syncAll } from "@/lib/offline/sync";
import { useSession } from "@/stores/session";
import { useUi } from "@/stores/ui";

/**
 * Pushes drafts saved on this device to the server whenever a real session and a connection are
 * both available: on app start, on reconnect, and when the service worker's Background Sync fires
 * while the app is open. Also refreshes the node registry from the server, so node types added by a
 * server deploy show up without waiting for a new app build.
 */
export function DraftSyncer() {
  const userId = useSession((s) => (s.status === "authenticated" && !s.offlineSession ? s.user?.id : undefined));
  const online = useUi((s) => s.online);

  useEffect(() => {
    if (!userId || !online) return;
    void syncAll(userId);
    void refreshRegistry((path) => api<Registry>(path));
  }, [userId, online]);

  useEffect(() => {
    if (!userId || !("serviceWorker" in navigator)) return;
    const onMessage = (e: MessageEvent) => {
      if (e.data?.type === "SYNC_DRAFTS") void syncAll(userId);
    };
    navigator.serviceWorker.addEventListener("message", onMessage);
    return () => navigator.serviceWorker.removeEventListener("message", onMessage);
  }, [userId]);

  return null;
}
