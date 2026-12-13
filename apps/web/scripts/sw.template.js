/* FlowMobile service worker. Generated from scripts/sw.template.js at build time; do not edit
 * public/sw.js by hand. __VERSION__ changes on every build, which is what triggers updates. */
const VERSION = "__VERSION__";
const SHELL_CACHE = `fm-shell-${VERSION}`;
const STATIC_CACHE = "fm-static-v1"; // hashed /_next/static files never change, so keep across versions
const OFFLINE_URL = "/offline";
const PRECACHE = [
  "/",
  "/login",
  OFFLINE_URL,
  "/manifest.webmanifest",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(SHELL_CACHE).then((c) => c.addAll(PRECACHE.map((u) => new Request(u, { cache: "reload" })))),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys.filter((k) => k.startsWith("fm-shell-") && k !== SHELL_CACHE).map((k) => caches.delete(k)),
      );
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("message", (event) => {
  const msg = event.data || {};
  if (msg.type === "SKIP_WAITING") self.skipWaiting();
  if (msg.type === "CACHE_URLS" && Array.isArray(msg.urls)) {
    event.waitUntil(
      Promise.all(
        msg.urls.map(async (u) => {
          const url = new URL(u, self.location.origin);
          if (url.origin !== self.location.origin || isApi(url)) return;
          const cache = await caches.open(url.pathname.startsWith("/_next/static/") ? STATIC_CACHE : SHELL_CACHE);
          if (!(await cache.match(url.pathname))) {
            const res = await fetch(url.pathname).catch(() => null);
            if (res && res.ok) await cache.put(url.pathname, res);
          }
        }),
      ),
    );
  }
});

function isApi(url) {
  return url.pathname.startsWith("/api/") || url.pathname.startsWith("/ws/");
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  // Never cache API data or auth: it is per-user and must come from the server.
  if (isApi(url)) return;
  // React Server Component payloads vary by request headers; let the router handle failures.
  if (req.headers.get("RSC") || url.searchParams.has("_rsc")) return;

  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(cacheFirst(req, STATIC_CACHE));
    return;
  }
  if (req.mode === "navigate") {
    event.respondWith(networkFirstPage(req));
    return;
  }
  event.respondWith(staleWhileRevalidate(req));
});

async function cacheFirst(req, cacheName) {
  const cache = await caches.open(cacheName);
  const hit = await cache.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok) cache.put(req, res.clone());
  return res;
}

async function networkFirstPage(req) {
  const cache = await caches.open(SHELL_CACHE);
  const key = new URL(req.url).pathname;
  try {
    const res = await fetch(req);
    if (res.ok && res.type === "basic") cache.put(key, res.clone());
    return res;
  } catch {
    return (await cache.match(key)) || (await cache.match(OFFLINE_URL)) || Response.error();
  }
}

async function staleWhileRevalidate(req) {
  const cache = await caches.open(SHELL_CACHE);
  const hit = await cache.match(req);
  const fresh = fetch(req)
    .then((res) => {
      if (res.ok) cache.put(req, res.clone());
      return res;
    })
    .catch(() => hit || Response.error());
  return hit || fresh;
}
