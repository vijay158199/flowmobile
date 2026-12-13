import { useUi } from "@/stores/ui";

/**
 * Registers /sw.js and wires the update flow:
 * a new worker waits until the user taps "Reload" on the toast, then takes over and the page reloads.
 */
export async function registerServiceWorker() {
  if (!("serviceWorker" in navigator)) return;
  try {
    const reg = await navigator.serviceWorker.register("/sw.js", { scope: "/" });

    // Reload only when the user accepted an update. The first install also fires controllerchange
    // (clients.claim), and reloading then would wipe whatever the user is typing.
    let updateAccepted = false;
    const offerUpdate = (worker: ServiceWorker) => {
      const apply = () => {
        updateAccepted = true;
        worker.postMessage({ type: "SKIP_WAITING" });
      };
      useUi.getState().setUpdateReady(apply);
      useUi.getState().toast({
        message: "A new version of FlowMobile is ready.",
        action: { label: "Reload", run: apply },
        persistent: true,
      });
    };

    if (reg.waiting && navigator.serviceWorker.controller) offerUpdate(reg.waiting);
    reg.addEventListener("updatefound", () => {
      const nw = reg.installing;
      nw?.addEventListener("statechange", () => {
        // Only an *update* needs a prompt; the very first install just starts working.
        if (nw.state === "installed" && navigator.serviceWorker.controller) offerUpdate(nw);
      });
    });

    let reloading = false;
    navigator.serviceWorker.addEventListener("controllerchange", () => {
      if (reloading || !updateAccepted) return;
      reloading = true;
      window.location.reload();
    });

    // The first page load happened before the worker existed, so hand it the files that page used.
    const ready = await navigator.serviceWorker.ready;
    const urls = performance
      .getEntriesByType("resource")
      .map((e) => e.name)
      .filter((u) => u.startsWith(location.origin) && u.includes("/_next/static/"));
    ready.active?.postMessage({ type: "CACHE_URLS", urls: [location.pathname, ...urls] });

    // Check for a new version hourly while the app stays open.
    setInterval(() => void reg.update(), 60 * 60 * 1000);
  } catch (e) {
    console.warn("Service worker registration failed", e);
  }
}
