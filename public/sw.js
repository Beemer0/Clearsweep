/*
 * ClearSweep offline service worker (read-only, static).
 * - App shell (home page, manifest, icon) is cached on install.
 * - Pages and other files: network first with a timeout, falling back to the cached copy,
 *   so any page loaded once works offline and a weak signal does not stall it.
 * - Hashed build assets (/_next/static/): cache first; their file names change every build.
 * - An uncached page while offline gets an honest "not saved for offline use" page.
 * The cache name carries the data version (?v=…), and old caches are removed on activate.
 * No background sync, push or other permissions.
 */
const VERSION = new URL(self.location.href).searchParams.get("v") || "dev";
const CACHE = `clearsweep-${VERSION}`;
const SCOPE = self.registration.scope;
const SHELL = [SCOPE, `${SCOPE}manifest.webmanifest`, `${SCOPE}icon.svg`];
const NETWORK_TIMEOUT_MS = 4000;

const OFFLINE_PAGE = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Offline · ClearSweep</title></head>
<body style="font-family:system-ui,sans-serif;background:#0a0c10;color:#f3f6fa;padding:2rem;line-height:1.5">
<h1>This page is not saved for offline use yet</h1>
<p>You are offline, and this page has not been opened on this device before. Pages you have opened while online are available offline.</p>
<p><a href="${SCOPE}" style="color:#7cc0ff;font-weight:600">Go to the home page</a></p>
</body></html>`;

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(SHELL)));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key.startsWith("clearsweep-") && key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") self.skipWaiting();
});

async function cacheFirst(request) {
  const cached = await caches.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok) (await caches.open(CACHE)).put(request, response.clone());
  return response;
}

function fetchWithTimeout(request) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), NETWORK_TIMEOUT_MS);
  return fetch(request, { signal: controller.signal }).finally(() => clearTimeout(timer));
}

async function networkFirst(request, isNavigation) {
  try {
    const response = await fetchWithTimeout(request);
    if (response.ok) (await caches.open(CACHE)).put(request, response.clone());
    return response;
  } catch (error) {
    const cached = (await caches.match(request)) || (await caches.match(request, { ignoreSearch: true }));
    if (cached) return cached;
    if (isNavigation) {
      return new Response(OFFLINE_PAGE, { status: 503, headers: { "Content-Type": "text/html; charset=utf-8" } });
    }
    throw error;
  }
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin || !request.url.startsWith(SCOPE)) return;
  if (url.pathname.includes("/_next/static/")) {
    event.respondWith(cacheFirst(request));
  } else {
    event.respondWith(networkFirst(request, request.mode === "navigate"));
  }
});
