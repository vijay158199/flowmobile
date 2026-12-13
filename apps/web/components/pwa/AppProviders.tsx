"use client";

import { useEffect } from "react";

import { Toaster } from "@/components/ui/Toaster";
import { applyTheme } from "@/lib/theme";
import { initThemeFromStorage, useUi, type BeforeInstallPromptEvent } from "@/stores/ui";

import { DraftSyncer } from "./DraftSyncer";
import { registerServiceWorker } from "./register-sw";

/** App-wide browser wiring: theme, network status, install prompt, service worker, toasts. */
export function AppProviders() {
  useEffect(() => {
    const ui = useUi.getState();

    // Theme: follow the system live when the preference is "system".
    const pref = initThemeFromStorage();
    applyTheme(pref);
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const onScheme = () => {
      if (useUi.getState().theme === "system") applyTheme("system");
    };
    mq.addEventListener("change", onScheme);

    // Network status.
    ui.setOnline(navigator.onLine);
    const onOnline = () => {
      useUi.getState().setOnline(true);
      useUi.getState().toast({ message: "Back online" });
    };
    const onOffline = () => useUi.getState().setOnline(false);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);

    // Install prompt (Chrome / Edge / Samsung Internet on Android).
    const standalone = window.matchMedia("(display-mode: standalone)").matches;
    ui.setInstalled(standalone);
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      useUi.getState().setInstallEvent(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      useUi.getState().setInstalled(true);
      useUi.getState().toast({ message: "FlowMobile was installed" });
    };
    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onInstalled);

    if (process.env.NODE_ENV === "production") void registerServiceWorker();

    return () => {
      mq.removeEventListener("change", onScheme);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  return (
    <>
      <DraftSyncer />
      <Toaster />
    </>
  );
}
