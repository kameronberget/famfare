// Famfare service worker: offline pages, a durable check-off queue, and Web Push.
// Plain JS with no build step (see README "Offline and notifications").

const VERSION = "v4";
// Registered as /sw.js?dev=1 under `next dev`, where build files keep their
// names while their contents change; caching them would serve stale code
const DEV = new URL(self.location.href).searchParams.has("dev");
const STATIC_CACHE = `famfare-static-${VERSION}`;
const PAGE_CACHE = `famfare-pages-${VERSION}`;
const OFFLINE_URL = "/offline.html";

// Family pages worth having offline. Parent-only pages are left out so a
// child on a shared device can't open a cached parent view.
const OFFLINE_PAGES = [/^\/$/, /^\/list$/, /^\/vote$/, /^\/recipes$/, /^\/recipes\/[0-9a-f-]{36}$/, /^\/stuff$/];

const QUEUE_DB = "famfare-offline";
const QUEUE_STORE = "checkoffs";
const CHECKOFF_PATH = /^\/api\/list-items\/[0-9a-f-]{36}\/check$/;

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(STATIC_CACHE)
      .then((cache) => cache.addAll([OFFLINE_URL, "/icon-192.png", "/manifest.webmanifest"]))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keep = new Set([STATIC_CACHE, PAGE_CACHE]);
      for (const key of await caches.keys()) {
        if (key.startsWith("famfare-") && !keep.has(key)) await caches.delete(key);
      }
      await self.clients.claim();
      await replayQueue();
    })(),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.method === "POST" && CHECKOFF_PATH.test(url.pathname)) {
    event.respondWith(checkOff(request));
    return;
  }
  if (request.method !== "GET") return;

  // Hashed build assets never change: cache first (production builds only)
  if (url.pathname.startsWith("/_next/")) {
    if (!DEV && url.pathname.startsWith("/_next/static/")) event.respondWith(cacheFirst(request));
    return;
  }

  // Full page loads: network first, falling back to the last copy we saw
  if (request.mode === "navigate") {
    event.respondWith(navigate(request, url));
  }
  // Everything else (RSC navigations, Server Actions, APIs) goes to the network;
  // Next.js keeps those pending and retries them while offline.
});

async function cacheFirst(request) {
  const cached = await caches.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok) (await caches.open(STATIC_CACHE)).put(request, response.clone());
  return response;
}

function isOfflinePage(url) {
  return OFFLINE_PAGES.some((pattern) => pattern.test(url.pathname));
}

async function navigate(request, url) {
  try {
    const response = await fetch(request);
    // Only cache real family pages, never redirects (e.g. to /login)
    if (response.ok && !response.redirected && isOfflinePage(url)) {
      (await caches.open(PAGE_CACHE)).put(url.pathname, response.clone());
    }
    return response;
  } catch {
    const cache = await caches.open(PAGE_CACHE);
    return (
      (await cache.match(url.pathname)) ??
      (await caches.match(OFFLINE_URL)) ??
      new Response("You're offline.", { status: 503, headers: { "Content-Type": "text/plain" } })
    );
  }
}

// Cache pages ahead of time so they open offline even if not visited yet
async function warm(paths) {
  const cache = await caches.open(PAGE_CACHE);
  await Promise.all(
    paths.map(async (path) => {
      const url = new URL(path, self.location.origin);
      if (!isOfflinePage(url)) return;
      try {
        const response = await fetch(url, { credentials: "same-origin" });
        if (response.ok && !response.redirected) await cache.put(url.pathname, response);
      } catch {
        // Offline or failed: keep the previous copy
      }
    }),
  );
}

self.addEventListener("message", (event) => {
  const data = event.data || {};
  if (data.type === "warm" && Array.isArray(data.paths)) event.waitUntil(warm(data.paths));
  // Sign-out or a profile switch: drop cached family pages from this device
  if (data.type === "clear-pages") event.waitUntil(caches.delete(PAGE_CACHE));
  if (data.type === "replay") event.waitUntil(replayQueue());
});

// ---------------------------------------------------------------------------
// Durable check-off queue: ticks made without a connection are saved in
// IndexedDB and sent when the connection returns, even if the app was closed.
// ---------------------------------------------------------------------------

function openQueue() {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open(QUEUE_DB, 1);
    open.onupgradeneeded = () => open.result.createObjectStore(QUEUE_STORE, { keyPath: "path" });
    open.onsuccess = () => resolve(open.result);
    open.onerror = () => reject(open.error);
  });
}

async function withStore(mode, fn) {
  const db = await openQueue();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(QUEUE_STORE, mode);
    const result = fn(tx.objectStore(QUEUE_STORE));
    tx.oncomplete = () => resolve(result && "result" in result ? result.result : undefined);
    tx.onerror = () => reject(tx.error);
  });
}

async function checkOff(request) {
  const body = await request.clone().text();
  try {
    const response = await fetch(request);
    if (response.status < 500) return response;
    throw new Error(`server ${response.status}`);
  } catch {
    // Latest tick per item wins, so ticking and unticking offline nets out
    const path = new URL(request.url).pathname;
    await withStore("readwrite", (store) => store.put({ path, body, queuedAt: Date.now() }));
    if (self.registration.sync) {
      try {
        await self.registration.sync.register("famfare-checkoffs");
      } catch {
        // Background Sync unsupported (Safari): replay on the next online event
      }
    }
    return new Response(JSON.stringify({ queued: true }), {
      status: 202,
      headers: { "Content-Type": "application/json" },
    });
  }
}

async function replayQueue() {
  const items = (await withStore("readonly", (store) => store.getAll())) || [];
  let sent = 0;
  for (const item of items) {
    try {
      const response = await fetch(item.path, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: item.body,
        credentials: "same-origin",
      });
      // 4xx (e.g. the item was removed) won't succeed on retry, so drop it too
      if (response.status < 500) {
        await withStore("readwrite", (store) => store.delete(item.path));
        sent++;
      }
    } catch {
      return; // Still offline; try again later
    }
  }
  if (sent > 0) {
    for (const client of await self.clients.matchAll({ type: "window" })) {
      client.postMessage({ type: "checkoffs-synced", count: sent });
    }
  }
}

self.addEventListener("sync", (event) => {
  if (event.tag === "famfare-checkoffs") event.waitUntil(replayQueue());
});

// ---------------------------------------------------------------------------
// Web Push
// ---------------------------------------------------------------------------

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { title: "Famfare", body: event.data ? event.data.text() : "" };
  }
  event.waitUntil(
    self.registration.showNotification(data.title || "Famfare", {
      body: data.body || "",
      icon: "/icon-192.png",
      badge: "/icon-192.png",
      tag: data.tag,
      data: { url: data.url || "/" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = new URL(event.notification.data?.url || "/", self.location.origin).href;
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      const existing = windows.find((w) => new URL(w.url).origin === self.location.origin);
      if (existing) {
        await existing.focus();
        return existing.navigate(target);
      }
      return self.clients.openWindow(target);
    })(),
  );
});
