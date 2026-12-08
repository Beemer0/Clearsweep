/**
 * Runs the real public/sw.js in a sandbox with a fake Cache Storage and network, so the
 * privacy rule (nothing is saved because it was viewed) and the offline behavior are tested.
 */
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { describe, expect, it, vi } from "vitest";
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

const withoutSearch = (url: string) => url.split("?")[0] ?? url;
const urlOf = (input: FetchInput) => (typeof input === "string" ? input : input.url);
const networkBody = (url: string) => `network: ${url}`;
const serveFromNetwork: FetchFn = async (input) => new Response(networkBody(urlOf(input)), { status: 200 });

class FakeCache {
  readonly entries = new Map<string, Response>();

  async match(url: string, options: { readonly ignoreSearch?: boolean } = {}): Promise<Response | undefined> {
    const normalize = options.ignoreSearch === true ? withoutSearch : (value: string) => value;
    const found = [...this.entries].find(([stored]) => normalize(stored) === normalize(url));
    return found?.[1].clone();
  }

  async put(url: string, response: Response): Promise<void> {
    this.entries.set(url, response);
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

function loadWorker(options: { readonly manifest?: PrecacheManifest | null; readonly active?: boolean } = {}) {
  const handlers = new Map<string, Handler>();
  const storage = new FakeCacheStorage();
  const fetch = vi.fn<FetchFn>(serveFromNetwork);
  const self = {
    registration: { scope: SCOPE, active: options.active === true ? {} : null },
    addEventListener: (type: string, handler: Handler) => handlers.set(type, handler),
    skipWaiting: vi.fn(async () => undefined),
    clients: { claim: vi.fn(async () => undefined) },
  };
  const manifest = options.manifest === undefined ? MANIFEST : options.manifest;
  const source = manifest === null ? SOURCE : injectPrecacheManifest(SOURCE, manifest);
  vm.runInNewContext(source, { self, caches: storage, fetch, Response, URL });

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
  const request = (url: string, init: Partial<FakeRequest> = {}): Promise<Response> | undefined => {
    let responded: Promise<Response> | undefined;
    const fakeRequest: FakeRequest = { url, method: init.method ?? "GET", mode: init.mode ?? "cors" };
    dispatch("fetch", { request: fakeRequest, respondWith: (response: Promise<Response>) => (responded = response) });
    return responded;
  };
  const message = (data: unknown) => dispatch("message", { data });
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

  it("takes over only when the page sends SKIP_WAITING (the officer pressed Reload)", () => {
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
