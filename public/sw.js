/*
 * ClearSweep offline service worker (read-only, static). Tested in tests/build/service-worker.test.ts.
 * - On install it saves every file of this build: the precache manifest below, which `postbuild`
 *   writes (src/lib/build/precache.ts). After one online visit the whole app works offline.
 *   Each download must match its SHA-256 integrity and must not redirect, so a truncated, altered
 *   or other-version file fails the install instead of being kept. A failed install stops its
 *   downloads; the next visit's update check retries and keeps what was already saved.
 * - An update copies the files that have not changed from the earlier build's copy, after checking
 *   them against the same SHA-256, and downloads only the rest. The saved bytes are the same either way.
 * - It never saves anything because it was opened. The offline copy is the same on every device,
 *   so it records nothing about which vehicles were viewed (CLAUDE.md, non-negotiable 2).
 * - GET and HEAD requests are answered from this build's copy (one consistent version, instant on
 *   a weak signal). Anything else goes to the network and is not stored.
 * - The cache is named after the manifest's revision. A new build changes this file; the browser
 *   installs the new worker in the background, and the page offers "Reload". The first install
 *   takes over at once. Old caches are deleted on activate, including those of earlier workers
 *   that cached pages as they were opened.
 * - After "Reload", pages caught halfway between the two builds are opened again (takeOver).
 * - Before that, the page asks the worker in use for a quiet moment (quietMoment), or Chrome may take
 *   30 s to switch.
 * No background sync, push or other permissions.
 */
const PRECACHE = /* @precache-manifest */ null;
const SCOPE = self.registration.scope;
const CACHE_PREFIX = "clearsweep-";
const CACHE = PRECACHE ? `${CACHE_PREFIX}${PRECACHE.revision}` : null;
// The copy has one version per URL.
const MATCH_OPTIONS = { ignoreVary: true };
// Next.js link prefetching sends HEAD requests for page URLs; they are answered from the copy too.
const ANSWERED_METHODS = ["GET", "HEAD"];
// Downloads at a time during install: quick on a good link, gentle on a weak one.
const PRECACHE_CONCURRENCY = 6;
// A quiet moment: this long without a request. One often leads to the next, so just "none now" is not enough.
const QUIET_MS = 250;
const QUIET_CHECK_MS = 50;
// The longest a page waits for one, so another busy tab cannot block the update.
const QUIET_LIMIT_MS = 2000;
// How long open pages get to reload themselves after an update takes over.
const SELF_RELOAD_MS = 2000;

let markActivated;
const activated = new Promise((resolve) => {
  markActivated = resolve;
});
let takeOverStarted = false;
// Ids of the pages answered while an update takes over. In memory only, never their addresses.
const answeredPages = new Set();
// Only a count and a time, for quietMoment: nothing about what was asked for.
let requestsInProgress = 0;
let lastRequestEnded = 0;

const OFFLINE_PAGE = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="dark"><title>Not available offline · ClearSweep</title></head>
<body><h1>This page is not available offline</h1>
<p>ClearSweep cannot be reached right now, and this address is not in the copy saved on this device.</p>
<p><a href="${SCOPE}">Go to the home page</a></p></body></html>`;

const OFFLINE_HEADERS = {
  "Content-Type": "text/html; charset=utf-8",
  "Content-Security-Policy": "default-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff",
};

/** The caches of earlier builds: the copy in use, and any an interrupted update left. None on a first install. */
async function earlierCopies() {
  try {
    const keys = await caches.keys();
    return await Promise.all(keys.filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE).map((key) => caches.open(key)));
  } catch {
    // Without them everything is downloaded, as on a first install. A damaged copy must not block the update that replaces it.
    return [];
  }
}

/** The SHA-256 of a saved file, written as in the manifest. */
async function integrityOf(response) {
  const digest = await crypto.subtle.digest("SHA-256", await response.arrayBuffer());
  return `sha256-${btoa(String.fromCharCode(...new Uint8Array(digest)))}`;
}

/** The file from an earlier build's copy, if it is byte for byte the one this build lists. */
async function unchangedFile(earlier, url, integrity) {
  for (const copy of earlier) {
    try {
      const saved = await copy.match(url, MATCH_OPTIONS);
      if (saved && (await integrityOf(saved.clone())) === integrity) return saved;
    } catch {
      // A saved file that cannot be read is as good as none: it is downloaded.
    }
  }
  return undefined;
}

/** Saves one file, unless an earlier, interrupted install of this revision already did. */
async function precacheFile(cache, earlier, file) {
  const url = `${SCOPE}${file.url}`;
  if (await cache.match(url)) return;
  const unchanged = await unchangedFile(earlier, url, file.integrity);
  if (unchanged) {
    await cache.put(url, unchanged);
    return;
  }
  const response = await fetch(url, { cache: "reload", integrity: file.integrity, redirect: "error" });
  if (!response.ok) throw new Error(`precache failed for ${url}: HTTP ${response.status}`);
  await cache.put(url, response);
}

async function precacheBuild() {
  if (!PRECACHE) throw new Error("sw.js has no precache manifest: deploy only the output of npm run build");
  const cache = await caches.open(CACHE);
  const earlier = await earlierCopies();
  let next = 0;
  let failed = false;
  async function downloader() {
    while (!failed && next < PRECACHE.files.length) {
      const file = PRECACHE.files[next];
      next += 1;
      try {
        await precacheFile(cache, earlier, file);
      } catch (error) {
        failed = true;
        throw error;
      }
    }
  }
  await Promise.all(Array.from({ length: PRECACHE_CONCURRENCY }, downloader));
}

self.addEventListener("install", (event) => {
  // Nothing to replace on the first install, so take over at once. Updates wait for "Reload".
  if (!self.registration.active) self.skipWaiting();
  event.waitUntil(precacheBuild());
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
      .then(markActivated),
  );
});

/** Opens a page again from this build. Without its fragment, or the browser would only scroll. */
async function reopen(page) {
  const url = new URL(page.url);
  url.hash = "";
  try {
    await page.navigate(url.href);
  } catch {
    // Closed meanwhile, or a browser without navigate(): the next page view is from this build.
  }
}

/**
 * Replaces the build in use because the reader pressed "Reload". Open pages reload themselves when
 * that happens. A page that was still loading cannot: its scripts belong to the old build, whose files
 * are gone here and on the host, so it would stay without styles, or whole but out of date. Those are
 * the pages this worker never answered, and it opens them again.
 */
async function takeOver() {
  if (takeOverStarted) return;
  // Not waiting: a page still showing an old prompt asked a worker that took over long ago.
  takeOverStarted = Boolean(self.registration.waiting);
  await self.skipWaiting();
  if (!takeOverStarted) return;
  await activated;
  await new Promise((resolve) => setTimeout(resolve, SELF_RELOAD_MS));
  const pages = await self.clients.matchAll({ type: "window" });
  await Promise.all(pages.filter((page) => !answeredPages.has(page.id)).map(reopen));
}

/**
 * Waits until no page has asked this worker for anything for a moment, counted from now: links that
 * just came into view may not have been asked for yet. An update that takes over then is in use at
 * once; while requests keep coming, Chrome holds it back until 30 s after the last.
 */
async function quietMoment() {
  const asked = Date.now();
  const isQuiet = () => requestsInProgress === 0 && Date.now() - Math.max(asked, lastRequestEnded) >= QUIET_MS;
  while (!isQuiet() && Date.now() - asked < QUIET_LIMIT_MS) {
    await new Promise((resolve) => setTimeout(resolve, QUIET_CHECK_MS));
  }
}

self.addEventListener("message", (event) => {
  const type = event.data && event.data.type;
  if (type === "SKIP_WAITING") event.waitUntil(takeOver());
  // The page in front is about to replace this worker (src/lib/take-update.ts).
  if (type === "WHEN_QUIET") event.waitUntil(quietMoment().then(() => event.ports[0].postMessage("quiet")));
});

function headersOnly(response) {
  return new Response(null, { status: response.status, statusText: response.statusText, headers: response.headers });
}

/**
 * The address without its query string (such as Next's ?_rsc=), which a static host ignores. Looked up
 * exactly: with the ignoreSearch option Chromium opens every saved file on a worker's first lookup.
 * That is about 0.1 s in Chrome, but seconds where opening a file is slow (a virus scanner checking each).
 */
function savedAddress(href) {
  const url = new URL(href);
  url.search = "";
  url.hash = "";
  return url.href;
}

async function fromCopy(href) {
  return CACHE ? (await caches.open(CACHE)).match(savedAddress(href), MATCH_OPTIONS) : undefined;
}

/** A page address typed without its trailing slash ("/about"): the copy holds "/about/". */
function withTrailingSlash(href) {
  const url = new URL(href);
  const last = url.pathname.split("/").pop() || "";
  if (last === "" || last.includes(".")) return null;
  url.pathname += "/";
  return url.href;
}

async function respond(request) {
  const cached = await fromCopy(request.url);
  if (cached) return request.method === "HEAD" ? headersOnly(cached) : cached;
  const slashed = request.mode === "navigate" ? withTrailingSlash(request.url) : null;
  if (slashed && (await fromCopy(slashed))) return Response.redirect(slashed, 301);
  try {
    return await fetch(request);
  } catch (error) {
    if (request.mode === "navigate") return new Response(OFFLINE_PAGE, { status: 503, headers: OFFLINE_HEADERS });
    throw error;
  }
}

async function respondAndCount(request) {
  requestsInProgress += 1;
  try {
    return await respond(request);
  } finally {
    requestsInProgress -= 1;
    lastRequestEnded = Date.now();
  }
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (!ANSWERED_METHODS.includes(request.method) || !request.url.startsWith(SCOPE)) return;
  if (takeOverStarted && event.resultingClientId) answeredPages.add(event.resultingClientId);
  event.respondWith(respondAndCount(request));
});
