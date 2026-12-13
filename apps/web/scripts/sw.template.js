/* FlowMobile service worker. Generated from scripts/sw.template.js at build time; do not edit
 * public/sw.js by hand. __VERSION__ changes on every build, which is what triggers updates. */
const VERSION = "__VERSION__";
const SHELL_CACHE = `fm-shell-${VERSION}`;
const STATIC_CACHE = "fm-static-v1"; // hashed /_next/static files never change, so keep across versions
const OFFLINE_URL = "/offline";
// App pages that must open with no connection. The editor is one static route for every workflow
// (/workflows/edit?id=...), so caching it once makes any workflow saved on the device editable.
const PRECACHE = [
  "/",
  "/login",
  "/workflows",
  "/workflows/edit",
  OFFLINE_URL,
  "/manifest.webmanifest",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const shell = await caches.open(SHELL_CACHE);
      await shell.addAll(PRECACHE.map((u) => new Request(u, { cache: "reload" })));
      // Also fetch the scripts and styles those pages load, so they work offline before ever being
      // visited online. Failures here are not fatal: the page would just need one online visit.
      const assets = new Set();
      for (const page of PRECACHE) {
        const res = await shell.match(page);
        if (!res || !(res.headers.get("content-type") || "").includes("text/html")) continue;
        const html = await res.text();
        for (const m of html.matchAll(/["'(](\/_next\/static\/[^"'()\s]+?)["')]/g)) assets.add(m[1].replace(/\\u0026/g, "&"));
      }
      const stat = await caches.open(STATIC_CACHE);
      await Promise.all(
        [...assets].map(async (u) => {
          if (await stat.match(u)) return;
          const r = await fetch(u).catch(() => null);
          if (r && r.ok) await stat.put(u, r);
        }),
      );
    })(),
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

/* ---------- Background Sync for drafts saved offline ----------
 * When connectivity returns, an open app syncs drafts itself (it holds the session). With no app
 * open, the worker does it: it exchanges the httpOnly refresh cookie for a short-lived access token
 * and saves each draft with the same optimistic-locking rules as the app. A conflict is only
 * recorded; the user resolves it in the editor. Mirrors lib/offline/db.ts and lib/offline/sync.ts. */
self.addEventListener("sync", (event) => {
  if (event.tag === "fm-sync-drafts") event.waitUntil(syncDrafts());
});

async function syncDrafts() {
  const clients = await self.clients.matchAll({ type: "window" });
  if (clients.length) {
    for (const c of clients) c.postMessage({ type: "SYNC_DRAFTS" });
    return;
  }
  const refresh = await fetch("/api/auth/refresh", { method: "POST", credentials: "same-origin" });
  if (refresh.status === 401) return; // signed out: drafts wait on the device for the next sign-in
  if (!refresh.ok) throw new Error("refresh failed"); // throwing makes the browser retry later
  const { access_token: token, user } = await refresh.json();
  const db = await idbOpen();
  const drafts = (await idbAll(db)).filter((d) => d.userId === user.id && (d.dirty || d.pendingCreate) && !d.conflict);
  const headers = { "Content-Type": "application/json", Authorization: `Bearer ${token}` };
  for (const d of drafts) {
    if (d.pendingCreate) {
      const r = await fetch("/api/workflows", { method: "POST", headers, body: JSON.stringify({ id: d.workflowId, name: d.name }) });
      if (!r.ok) continue;
      await idbUpdate(db, d.workflowId, (cur) => ({ ...cur, pendingCreate: false }));
    }
    const r = await fetch(`/api/workflows/${d.workflowId}/draft`, {
      method: "PUT",
      headers,
      body: JSON.stringify({ draft: { ...d.doc, name: d.name }, base_rev: d.baseRev, force: false }),
    });
    const body = await r.json().catch(() => null);
    if (r.ok) {
      await idbUpdate(db, d.workflowId, (cur) => ({ ...cur, baseRev: body.draft_rev, dirty: cur.updatedAt !== d.updatedAt, conflict: null, error: null }));
    } else if (r.status === 409 && body && "server_rev" in body) {
      await idbUpdate(db, d.workflowId, (cur) => ({ ...cur, conflict: { serverRev: body.server_rev, serverDoc: body.server_draft } }));
    } else if (r.status >= 400 && r.status < 500 && r.status !== 401 && r.status !== 429) {
      await idbUpdate(db, d.workflowId, (cur) => ({ ...cur, error: (body && typeof body.detail === "string" && body.detail) || `Save failed (${r.status})` }));
    }
  }
}

function idbOpen() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open("flowmobile", 1);
    req.onupgradeneeded = () => {
      const store = req.result.createObjectStore("drafts", { keyPath: "workflowId" });
      store.createIndex("userId", "userId");
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function idbAll(db) {
  return new Promise((resolve, reject) => {
    const req = db.transaction("drafts").objectStore("drafts").getAll();
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function idbUpdate(db, id, fn) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction("drafts", "readwrite");
    const store = tx.objectStore("drafts");
    const get = store.get(id);
    get.onsuccess = () => {
      if (get.result) store.put(fn(get.result));
    };
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}
