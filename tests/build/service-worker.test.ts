/**
 * Runs the real public/sw.js in a sandbox with a fake Cache Storage and network, so the
 * privacy rule (nothing is saved because it was viewed) and the offline behavior are tested.
 */
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { injectPrecacheManifest, type PrecacheManifest } from "@/lib/build/precache";

const SOURCE = fs.readFileSync(path.join(process.cwd(), "public", "sw.js"), "utf8");
// A base-path deployment: the worker's scope is a sub-folder.
const SCOPE = "https://example.com/clearsweep/";
const MANIFEST: PrecacheManifest = {
  revision: "0123456789abcdef",
  files: [
    { url: "", integrity: "sha256-home" },
    { url: "about/", integrity: "sha256-about" },
    { url: "about/index.txt", integrity: "sha256-payload" },
  ],
};
const CACHE = `clearsweep-${MANIFEST.revision}`;

type Handler = (event: unknown) => void;
type FetchInput = string | { readonly url: string };
type FetchFn = (input: FetchInput, init?: RequestInit) => Promise<Response>;

interface FakeRequest {
  readonly url: string;
  readonly method: string;
  readonly mode: string;
}

interface FakeRequestInit extends Partial<FakeRequest> {
  readonly resultingClientId?: string;
}

const urlOf = (input: FetchInput) => (typeof input === "string" ? input : input.url);
const networkBody = (url: string) => `network: ${url}`;
const serveFromNetwork: FetchFn = async (input) => new Response(networkBody(urlOf(input)), { status: 200 });

class FakeCache {
  readonly entries = new Map<string, Response>();

  /** Exact addresses only: with ignoreSearch, Chromium opens every saved file on the first lookup. */
  async match(input: FetchInput, options: { readonly ignoreSearch?: boolean } = {}): Promise<Response | undefined> {
    if (options.ignoreSearch === true) throw new Error("ignoreSearch makes Chromium scan the whole copy");
    return this.entries.get(urlOf(input))?.clone();
  }

  async put(input: FetchInput, response: Response): Promise<void> {
    this.entries.set(urlOf(input), response);
  }
}

class FakeCacheStorage {
  readonly stores = new Map<string, FakeCache>();

  async open(name: string): Promise<FakeCache> {
    const store = this.stores.get(name) ?? new FakeCache();
    this.stores.set(name, store);
    return store;
  }

  async keys(): Promise<string[]> {
    return [...this.stores.keys()];
  }

  async delete(name: string): Promise<boolean> {
    return this.stores.delete(name);
  }
}

/** An open page, as the worker sees it. */
const fakeClient = (id: string, url: string) => ({ id, url, navigate: vi.fn<(url: string) => Promise<null>>(async () => null) });
type FakeClient = ReturnType<typeof fakeClient>;

interface WorkerOptions {
  readonly manifest?: PrecacheManifest | null;
  readonly active?: boolean;
  /** This worker is installed and waits for Reload. */
  readonly waiting?: boolean;
  readonly clients?: readonly FakeClient[];
}

function loadWorker(options: WorkerOptions = {}) {
  const handlers = new Map<string, Handler>();
  const storage = new FakeCacheStorage();
  const fetch = vi.fn<FetchFn>(serveFromNetwork);
  const self = {
    registration: { scope: SCOPE, active: options.active === true ? {} : null, waiting: options.waiting === true ? {} : null },
    addEventListener: (type: string, handler: Handler) => handlers.set(type, handler),
    skipWaiting: vi.fn(async () => undefined),
    clients: { claim: vi.fn(async () => undefined), matchAll: vi.fn(async () => options.clients ?? []) },
  };
  const manifest = options.manifest === undefined ? MANIFEST : options.manifest;
  const source = manifest === null ? SOURCE : injectPrecacheManifest(SOURCE, manifest);
  vm.runInNewContext(source, { self, caches: storage, fetch, Response, URL, setTimeout, Date, crypto, btoa });

  const dispatch = (type: string, event: unknown) => {
    const handler = handlers.get(type);
    if (handler === undefined) throw new Error(`sw.js has no ${type} handler`);
    handler(event);
  };
  const lifecycle = (type: "install" | "activate") => {
    let pending: Promise<unknown> = Promise.resolve();
    dispatch(type, { waitUntil: (promise: Promise<unknown>) => (pending = promise) });
    return pending;
  };
  const request = (url: string, init: FakeRequestInit = {}): Promise<Response> | undefined => {
    let responded: Promise<Response> | undefined;
    const fakeRequest: FakeRequest = { url, method: init.method ?? "GET", mode: init.mode ?? "cors" };
    dispatch("fetch", {
      request: fakeRequest,
      resultingClientId: init.resultingClientId ?? "",
      respondWith: (response: Promise<Response>) => (responded = response),
    });
    return responded;
  };
  const message = (data: unknown, ports: readonly unknown[] = []) => {
    let pending: Promise<unknown> = Promise.resolve();
    dispatch("message", { data, ports, waitUntil: (promise: Promise<unknown>) => (pending = promise) });
    return pending;
  };
  return { self, fetch, storage, install: () => lifecycle("install"), activate: () => lifecycle("activate"), request, message };
}

const manyFiles = (count: number): PrecacheManifest => ({
  revision: MANIFEST.revision,
  files: Array.from({ length: count }, (_, index) => ({ url: `file-${index}.txt`, integrity: "sha256-file" })),
});
const tick = () => new Promise((resolve) => setTimeout(resolve, 1));

const cachedUrls = async (worker: ReturnType<typeof loadWorker>) => [...(await worker.storage.open(CACHE)).entries.keys()].sort();

describe("service worker install", () => {
  it("saves every manifest file at the worker's scope, checking integrity and refusing redirects", async () => {
    const worker = loadWorker();

    await worker.install();

    expect(await cachedUrls(worker)).toEqual([SCOPE, `${SCOPE}about/`, `${SCOPE}about/index.txt`]);
    expect(worker.fetch).toHaveBeenCalledWith(`${SCOPE}about/`, { cache: "reload", integrity: "sha256-about", redirect: "error" });
  });

  it("takes over at once on first install, but waits for the page's Reload when updating", async () => {
    const first = loadWorker();
    const update = loadWorker({ active: true });

    await Promise.all([first.install(), update.install()]);

    expect(first.self.skipWaiting).toHaveBeenCalled();
    expect(update.self.skipWaiting).not.toHaveBeenCalled();
  });

  it("fails when a file cannot be saved, and a retry fetches only what is missing", async () => {
    const worker = loadWorker();
    worker.fetch.mockImplementation(async (input) =>
      urlOf(input).endsWith("index.txt") ? new Response("missing", { status: 404 }) : serveFromNetwork(input),
    );

    await expect(worker.install()).rejects.toThrow(/HTTP 404/);

    worker.fetch.mockClear();
    worker.fetch.mockImplementation(serveFromNetwork);
    await worker.install();

    expect(worker.fetch.mock.calls.map(([input]) => urlOf(input))).toEqual([`${SCOPE}about/index.txt`]);
    expect(await cachedUrls(worker)).toHaveLength(3);
  });

  it("downloads at most six files at a time, and saves them all", async () => {
    const worker = loadWorker({ manifest: manyFiles(20) });
    let inFlight = 0;
    let peak = 0;
    worker.fetch.mockImplementation(async (input) => {
      inFlight += 1;
      peak = Math.max(peak, inFlight);
      await tick();
      inFlight -= 1;
      return serveFromNetwork(input);
    });

    await worker.install();

    expect(peak).toBe(6);
    expect(await cachedUrls(worker)).toHaveLength(20);
  });

  it("stops starting downloads once one fails", async () => {
    const worker = loadWorker({ manifest: manyFiles(20) });
    worker.fetch.mockImplementation(async (input) => {
      if (urlOf(input).endsWith("file-0.txt")) return new Response("missing", { status: 404 });
      await tick();
      return serveFromNetwork(input);
    });

    await expect(worker.install()).rejects.toThrow(/HTTP 404/);
    await new Promise((resolve) => setTimeout(resolve, 20));

    expect(worker.fetch).toHaveBeenCalledTimes(6);
  });

  it("takes over only when the page sends SKIP_WAITING (the user pressed Reload)", () => {
    const update = loadWorker({ active: true });

    update.message({ type: "something-else" });
    expect(update.self.skipWaiting).not.toHaveBeenCalled();
    update.message({ type: "SKIP_WAITING" });
    expect(update.self.skipWaiting).toHaveBeenCalled();
  });

  it("refuses to install a worker that was never built", async () => {
    await expect(loadWorker({ manifest: null }).install()).rejects.toThrow(/no precache manifest/);
  });
});

describe("service worker requests", () => {
  async function installed() {
    const worker = loadWorker();
    await worker.install();
    worker.fetch.mockClear();
    return worker;
  }

  it("answers from the saved copy, ignoring query strings such as ?_rsc=", async () => {
    const worker = await installed();

    const response = await worker.request(`${SCOPE}about/index.txt?_rsc=abc`);

    expect(await response?.text()).toBe(networkBody(`${SCOPE}about/index.txt`));
    expect(worker.fetch).not.toHaveBeenCalled();
  });

  it("answers HEAD requests from the copy with headers only", async () => {
    const worker = await installed();

    const response = await worker.request(`${SCOPE}about/`, { method: "HEAD" });

    expect(response?.status).toBe(200);
    expect(response?.body).toBeNull();
  });

  it("sends other addresses to the network and never saves what was viewed", async () => {
    const worker = await installed();

    const response = await worker.request(`${SCOPE}vehicles/example-make/example-model/`, { mode: "navigate" });

    expect(await response?.text()).toBe(networkBody(`${SCOPE}vehicles/example-make/example-model/`));
    expect(await cachedUrls(worker)).toEqual([SCOPE, `${SCOPE}about/`, `${SCOPE}about/index.txt`]);
  });

  it("redirects a page address without its trailing slash to the saved page", async () => {
    const worker = await installed();

    const response = await worker.request(`${SCOPE}about`, { mode: "navigate" });

    expect(response?.status).toBe(301);
    expect(response?.headers.get("Location")).toBe(`${SCOPE}about/`);
  });

  it("shows the offline page for an unsaved page when the network fails, with a locked-down policy", async () => {
    const worker = await installed();
    worker.fetch.mockRejectedValue(new TypeError("Failed to fetch"));

    const page = await worker.request(`${SCOPE}not-saved/`, { mode: "navigate" });

    expect(page?.status).toBe(503);
    expect(page?.headers.get("Content-Security-Policy")).toContain("default-src 'none'");
    expect(page?.headers.get("Content-Security-Policy")).toContain("frame-ancestors 'none'");
    expect(await page?.text()).toContain("not available offline");
    await expect(worker.request(`${SCOPE}not-saved.txt`)).rejects.toThrow(/Failed to fetch/);
  });

  it("leaves other methods, other folders and other sites to the browser", async () => {
    const worker = await installed();

    expect(worker.request(`${SCOPE}about/`, { method: "POST" })).toBeUndefined();
    expect(worker.request("https://example.com/other-app/")).toBeUndefined();
    expect(worker.request("https://example.org/clearsweep/")).toBeUndefined();
  });
});

const integrityOf = (body: string) => `sha256-${createHash("sha256").update(body).digest("base64")}`;
/** The files of an update, listed with the integrity of what the network serves for each. */
const UPDATE: PrecacheManifest = {
  revision: MANIFEST.revision,
  files: ["", "about/", "styles.css"].map((url) => ({ url, integrity: integrityOf(networkBody(`${SCOPE}${url}`)) })),
};
const STYLES = `${SCOPE}styles.css`;

describe("service worker install over an earlier copy", () => {
  /** An update about to install, with `saved` in the caches of earlier builds: cache name → address → body. */
  async function updateOver(saved: Readonly<Record<string, Readonly<Record<string, string | Response>>>>) {
    const worker = loadWorker({ manifest: UPDATE, active: true });
    for (const [name, files] of Object.entries(saved)) {
      const cache = await worker.storage.open(name);
      for (const [url, body] of Object.entries(files)) await cache.put(url, typeof body === "string" ? new Response(body) : body);
    }
    return worker;
  }
  const downloaded = (worker: ReturnType<typeof loadWorker>) => worker.fetch.mock.calls.map(([input]) => urlOf(input)).sort();

  it("keeps a file whose bytes have not changed, and downloads the others, checked as on a first install", async () => {
    const worker = await updateOver({ "clearsweep-old": { [SCOPE]: "the old home page", [STYLES]: networkBody(STYLES) } });

    await worker.install();

    expect(downloaded(worker)).toEqual([SCOPE, `${SCOPE}about/`]);
    expect(worker.fetch).toHaveBeenCalledWith(SCOPE, { cache: "reload", integrity: UPDATE.files[0]?.integrity, redirect: "error" });
    expect(await cachedUrls(worker)).toEqual([SCOPE, `${SCOPE}about/`, STYLES]);
    const copy = await worker.storage.open(CACHE);
    expect(await (await copy.match(STYLES))?.text()).toBe(networkBody(STYLES));
    expect(await (await copy.match(SCOPE))?.text()).toBe(networkBody(SCOPE));
  });

  it("leaves the copy in use as it was, for the pages still open on it", async () => {
    const worker = await updateOver({ "clearsweep-old": { [STYLES]: networkBody(STYLES) } });

    await worker.install();

    expect(await (await (await worker.storage.open("clearsweep-old")).match(STYLES))?.text()).toBe(networkBody(STYLES));
  });

  it("looks through every earlier copy, such as one an interrupted update left", async () => {
    const worker = await updateOver({ "clearsweep-old": { [STYLES]: "old styles" }, "clearsweep-interrupted": { [STYLES]: networkBody(STYLES) } });

    await worker.install();

    expect(downloaded(worker)).not.toContain(STYLES);
  });

  it("downloads a file whose earlier copy cannot be read", async () => {
    const damaged = new Response(networkBody(STYLES));
    damaged.clone = () => ({ arrayBuffer: () => Promise.reject(new Error("damaged")), clone: damaged.clone }) as unknown as Response;
    const worker = await updateOver({ "clearsweep-old": { [STYLES]: damaged } });

    await worker.install();

    expect(downloaded(worker)).toContain(STYLES);
    expect(await cachedUrls(worker)).toHaveLength(3);
  });

  it("downloads everything when an earlier copy cannot be opened, rather than failing the update", async () => {
    const worker = await updateOver({ "clearsweep-old": { [STYLES]: networkBody(STYLES) } });
    const open = worker.storage.open.bind(worker.storage);
    worker.storage.open = (name) => (name === "clearsweep-old" ? Promise.reject(new Error("damaged")) : open(name));

    await worker.install();

    expect(downloaded(worker)).toEqual([SCOPE, `${SCOPE}about/`, STYLES]);
  });

  it("does not look in the caches of other apps on the same address", async () => {
    const worker = await updateOver({ "other-app": { [STYLES]: networkBody(STYLES) } });

    await worker.install();

    expect(downloaded(worker)).toContain(STYLES);
  });
});

/** What an earlier build saved; the update is installed next to it and waits for Reload. */
const OLD_COPY = "clearsweep-ffffffffffffffff";
const OLD_STYLES = `${SCOPE}_next/static/chunks/old.css`;
const PAGE = `${SCOPE}about/`;

describe("service worker update", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  /** Reload was pressed and the update has taken over; `pages` are open in the browser. */
  async function takenOver(pages: readonly FakeClient[]) {
    const worker = loadWorker({ active: true, waiting: true, clients: pages });
    await (await worker.storage.open(OLD_COPY)).put(OLD_STYLES, new Response("old styles"));
    await worker.install();
    const settled = worker.message({ type: "SKIP_WAITING" });
    await worker.activate();
    return { worker, settled };
  }

  it("reopens a page it did not answer itself: that page still shows the old build, or lost its files", async () => {
    const leftBehind = fakeClient("left-behind", `${PAGE}?from=link#sources`);
    const { settled } = await takenOver([leftBehind]);

    await vi.runAllTimersAsync();
    await settled;

    // Without the fragment, or the browser would only scroll.
    expect(leftBehind.navigate.mock.calls).toEqual([[`${PAGE}?from=link`]]);
  });

  it("leaves alone the pages it answered, such as the tab that was just reloaded", async () => {
    const reloaded = fakeClient("reloaded", PAGE);
    const { worker, settled } = await takenOver([reloaded]);
    await worker.request(PAGE, { mode: "navigate", resultingClientId: "reloaded" });

    await vi.runAllTimersAsync();
    await settled;

    expect(reloaded.navigate).not.toHaveBeenCalled();
  });

  it("gives open pages a moment to reload themselves first", async () => {
    const page = fakeClient("open", PAGE);
    await takenOver([page]);

    await vi.advanceTimersByTimeAsync(1000);
    expect(page.navigate).not.toHaveBeenCalled();

    await vi.runAllTimersAsync();
    expect(page.navigate).toHaveBeenCalledTimes(1);
  });

  it("does this once, however often Reload is pressed", async () => {
    const leftBehind = fakeClient("left-behind", PAGE);
    const { worker, settled } = await takenOver([leftBehind]);
    const second = worker.message({ type: "SKIP_WAITING" });

    await vi.runAllTimersAsync();
    await Promise.all([settled, second]);
    await Promise.all([worker.message({ type: "SKIP_WAITING" }), vi.runAllTimersAsync()]);

    expect(leftBehind.navigate).toHaveBeenCalledTimes(1);
  });

  it("carries on when a page is closed meanwhile or the browser cannot reopen it", async () => {
    const closed = fakeClient("closed", PAGE);
    closed.navigate.mockRejectedValue(new TypeError("gone"));
    const other = fakeClient("other", PAGE);
    const { settled } = await takenOver([closed, other]);

    await vi.runAllTimersAsync();

    await expect(settled).resolves.toBeUndefined();
    expect(other.navigate).toHaveBeenCalledTimes(1);
  });

  it("does nothing when an old prompt asks a worker that took over long ago", async () => {
    const page = fakeClient("open", PAGE);
    const worker = loadWorker({ active: true, clients: [page] });

    const settled = vi.fn();
    void worker.message({ type: "SKIP_WAITING" }).then(settled);
    await vi.runAllTimersAsync();

    // Or the browser would keep the worker alive, waiting for an activation that is long over.
    expect(settled).toHaveBeenCalled();
    expect(page.navigate).not.toHaveBeenCalled();
  });

  it("never reopens anything on a first install", async () => {
    const page = fakeClient("first-visit", PAGE);
    const worker = loadWorker({ clients: [page] });

    await worker.install();
    await worker.activate();
    await vi.runAllTimersAsync();

    expect(page.navigate).not.toHaveBeenCalled();
  });
});

/**
 * Before the page asks an update to take over, it asks the worker in use for a quiet moment: Chrome
 * holds the update back for 30 s if a page asks for something just then.
 */
describe("service worker quiet moment", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  /** An installed worker whose network answers only when told to, and a page asking for quiet. */
  async function busyWorker() {
    const worker = loadWorker();
    await worker.install();
    let answerRequest = () => {};
    worker.fetch.mockImplementation(() => new Promise((resolve) => (answerRequest = () => resolve(new Response("late")))));
    const port = { postMessage: vi.fn() };
    const ask = () => worker.message({ type: "WHEN_QUIET" }, [port]);
    return { worker, port, ask, answerRequest: () => answerRequest() };
  }
  const UNSAVED = `${SCOPE}not-saved.txt`;

  it("answers a quarter of a second later when idle: a link that just came into view may still be asked for", async () => {
    const { port, ask } = await busyWorker();
    await vi.advanceTimersByTimeAsync(60_000);

    const settled = ask();
    await vi.advanceTimersByTimeAsync(200);
    expect(port.postMessage).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(50);
    await settled;

    expect(port.postMessage).toHaveBeenCalledTimes(1);
  });

  it("waits while a request is in progress, and a little longer in case another follows", async () => {
    const { worker, port, ask, answerRequest } = await busyWorker();
    const request = worker.request(UNSAVED);
    void ask();

    await vi.advanceTimersByTimeAsync(1000);
    expect(port.postMessage).not.toHaveBeenCalled();

    answerRequest();
    await request;
    await vi.advanceTimersByTimeAsync(200);
    expect(port.postMessage).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(150);
    expect(port.postMessage).toHaveBeenCalledTimes(1);
  });

  it("counts a failed request as over", async () => {
    const { worker, port, ask } = await busyWorker();
    worker.fetch.mockRejectedValue(new TypeError("Failed to fetch"));
    await expect(worker.request(UNSAVED)).rejects.toThrow(/Failed to fetch/);
    void ask();

    await vi.advanceTimersByTimeAsync(350);

    expect(port.postMessage).toHaveBeenCalledTimes(1);
  });

  it("answers after 2 seconds even if it is still busy, so the update is never stuck behind it", async () => {
    const { worker, port, ask } = await busyWorker();
    void worker.request(UNSAVED);
    const settled = ask();

    await vi.advanceTimersByTimeAsync(1900);
    expect(port.postMessage).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(200);

    expect(port.postMessage).toHaveBeenCalledTimes(1);
    await expect(settled).resolves.toBeUndefined();
  });
});

describe("service worker activate", () => {
  it("deletes every other ClearSweep cache, including ones that saved viewed pages, then takes control", async () => {
    const worker = loadWorker();
    await worker.install();
    await Promise.all(["clearsweep-2026-12-07+abc1234", "clearsweep-ffffffffffffffff", "another-app"].map((name) => worker.storage.open(name)));

    await worker.activate();

    expect(await worker.storage.keys()).toEqual([CACHE, "another-app"]);
    expect(worker.self.clients.claim).toHaveBeenCalled();
  });
});
