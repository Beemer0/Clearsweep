import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  BODY_PREFIX_BYTES,
  SOURCE_CHECK_DEFAULTS,
  checkSources,
  type CheckOptions,
  type FetchLike,
  type FetchResponse,
} from "@/lib/sources/check";
import type { CitedUrl } from "@/lib/sources/collect";

const PDF = "https://example.com/docs/example-manual.pdf";
const PAGE = "https://example.com/press/example-release";
const OTHER_HOST_PAGE = "https://example.org/press/example-release";
const FILE = "vehicles/example-make/example-model/2019-2024-gen3.json";

interface Call {
  readonly url: string;
  readonly method: string;
  readonly headers: Readonly<Record<string, string>>;
}

type Reply = FetchResponse | Error;
type Handler = (url: string, method: string, callIndex: number) => Reply;

interface ReplyInit {
  readonly url?: string;
  readonly contentType?: string;
  readonly body?: string | readonly Uint8Array[];
}

function bytes(text: string): Uint8Array {
  return new TextEncoder().encode(text);
}

/** A body stream that records whether the reader cancelled it. */
function trackedStream(chunks: readonly Uint8Array[]) {
  const state = { cancelled: false, pulled: 0 };
  const queue = [...chunks];
  const stream = new ReadableStream<Uint8Array>({
    pull(controller) {
      const next = queue.shift();
      state.pulled += 1;
      if (next === undefined) controller.close();
      else controller.enqueue(next);
    },
    cancel() {
      state.cancelled = true;
    },
  });
  return { stream, state };
}

function reply(status: number, init: ReplyInit = {}): FetchResponse {
  const headers = new Headers(init.contentType === undefined ? {} : { "content-type": init.contentType });
  const chunks = typeof init.body === "string" ? [bytes(init.body)] : init.body;
  return {
    status,
    url: init.url ?? "",
    headers,
    body: chunks === undefined ? null : trackedStream(chunks).stream,
  };
}

function fakeFetch(handler: Handler): { readonly fetch: FetchLike; readonly calls: Call[] } {
  const calls: Call[] = [];
  const fetch: FetchLike = async (url, init) => {
    const method = init.method ?? "GET";
    calls.push({ url, method, headers: { ...(init.headers as Record<string, string>) } });
    const result = handler(url, method, calls.length - 1);
    if (result instanceof Error) throw result;
    return result;
  };
  return { fetch, calls };
}

function options(fetch: FetchLike, overrides: Partial<CheckOptions> = {}): CheckOptions & { readonly slept: number[] } {
  const slept: number[] = [];
  return {
    ...SOURCE_CHECK_DEFAULTS,
    fetch,
    sleep: async (ms) => {
      slept.push(ms);
    },
    slept,
    ...overrides,
  };
}

const cite = (...urls: string[]): CitedUrl[] => urls.map((url) => ({ url, citedIn: [FILE] }));

function networkError(code: string): Error {
  return new TypeError("fetch failed", { cause: Object.assign(new Error(`getaddrinfo ${code} example.com`), { code }) });
}

describe("checkSources: HEAD, then a ranged GET", () => {
  it("settles a URL with one HEAD request when the answer is conclusive", async () => {
    const { fetch, calls } = fakeFetch(() => reply(200, { url: PDF, contentType: "application/pdf" }));

    const results = await checkSources(cite(PDF), options(fetch));

    expect(results).toEqual([{ url: PDF, citedIn: [FILE], status: "OK", detail: "application/pdf" }]);
    expect(calls.map((call) => call.method)).toEqual(["HEAD"]);
  });

  it("falls back to a ranged GET when the server refuses HEAD", async () => {
    const { fetch, calls } = fakeFetch((_url, method) =>
      method === "HEAD" ? reply(405) : reply(206, { url: PDF, contentType: "application/pdf", body: "%PDF-1.6" }),
    );

    const [result] = await checkSources(cite(PDF), options(fetch));

    expect(result?.status).toBe("OK");
    expect(calls.map((call) => call.method)).toEqual(["HEAD", "GET"]);
    expect(calls[1]?.headers).toMatchObject({ Range: `bytes=0-${BODY_PREFIX_BYTES - 1}`, "Accept-Encoding": "identity" });
    expect(calls[0]?.headers).not.toHaveProperty("Range");
  });

  it("uses the GET body to recognise a PDF served under a generic content type", async () => {
    const { fetch } = fakeFetch(() => reply(200, { url: PDF, contentType: "application/octet-stream", body: "%PDF-1.4" }));

    const [result] = await checkSources(cite(PDF), options(fetch));

    expect(result).toMatchObject({ status: "OK", detail: "PDF document" });
  });

  it("confirms a stub with the GET body: an HTML page for a .pdf URL", async () => {
    const stub = "<!DOCTYPE html><html><script>window.location='?sisuffix=ff'</script></html>";
    const { fetch, calls } = fakeFetch(() => reply(200, { url: PDF, contentType: "text/html", body: stub }));

    const [result] = await checkSources(cite(PDF), options(fetch));

    expect(result).toMatchObject({ status: "STUB", detail: "HTML page instead of a PDF" });
    expect(calls).toHaveLength(2);
  });

  it("reads only the start of a body and cancels the rest of the download", async () => {
    const big = trackedStream(Array.from({ length: 50 }, () => new Uint8Array(512).fill(0x25)));
    const { fetch } = fakeFetch((_url, method) =>
      method === "HEAD" ? reply(403) : { status: 200, url: PDF, headers: new Headers({ "content-type": "application/pdf" }), body: big.stream },
    );

    await checkSources(cite(PDF), options(fetch));

    expect(big.state.cancelled).toBe(true);
    expect(big.state.pulled).toBeLessThan(10);
  });

  it("keeps the cited URL as the final one when the response does not report a URL", async () => {
    const { fetch } = fakeFetch(() => reply(200, { contentType: "text/html" }));

    const [result] = await checkSources(cite(PAGE), options(fetch));

    expect(result?.status).toBe("OK");
  });

  it("sends a generic user agent and no personal details on every request", async () => {
    const { fetch, calls } = fakeFetch((_url, method) => (method === "HEAD" ? reply(404) : reply(404)));

    await checkSources(cite(PAGE), options(fetch));

    for (const call of calls) {
      expect(call.headers["User-Agent"]).toBe(SOURCE_CHECK_DEFAULTS.userAgent);
      expect(Object.keys(call.headers).sort()).toEqual(
        call.method === "GET" ? ["Accept", "Accept-Encoding", "Accept-Language", "Range", "User-Agent"] : ["Accept", "Accept-Language", "User-Agent"],
      );
    }
    expect(SOURCE_CHECK_DEFAULTS.userAgent).not.toMatch(/@|https?:/);
  });
});

describe("checkSources: failures and retries", () => {
  it("does not retry a 404: both requests agree the document is gone", async () => {
    const { fetch, calls } = fakeFetch(() => reply(404, { url: PAGE }));
    const opts = options(fetch);

    const [result] = await checkSources(cite(PAGE), opts);

    expect(result).toMatchObject({ status: "BROKEN", detail: "HTTP 404" });
    expect(calls).toHaveLength(2);
    expect(opts.slept).not.toContain(opts.retryDelayMs);
  });

  it("retries once, after a pause, when the failure looks transient", async () => {
    const { fetch, calls } = fakeFetch((_url, _method, index) =>
      index < 2 ? reply(503) : reply(200, { url: PAGE, contentType: "text/html" }),
    );
    const opts = options(fetch);

    const [result] = await checkSources(cite(PAGE), opts);

    expect(result?.status).toBe("OK");
    expect(calls.map((call) => call.method)).toEqual(["HEAD", "GET", "HEAD"]);
    expect(opts.slept).toContain(opts.retryDelayMs);
  });

  it("reports a network error by its code when the retry fails too", async () => {
    const { fetch, calls } = fakeFetch(() => networkError("ENOTFOUND"));

    const [result] = await checkSources(cite(PAGE), options(fetch));

    expect(result).toMatchObject({ status: "BROKEN", detail: "ENOTFOUND" });
    expect(calls).toHaveLength(4);
  });

  it("describes a timeout, and errors without a code by their message", async () => {
    const timeout = Object.assign(new Error("The operation was aborted due to timeout"), { name: "TimeoutError" });
    const loop = new TypeError("fetch failed", { cause: new Error("redirect count exceeded") });
    const { fetch } = fakeFetch((url) => (url === PAGE ? timeout : loop));

    const results = await checkSources(cite(PAGE, OTHER_HOST_PAGE), options(fetch, { timeoutMs: 20_000 }));

    expect(results.map((result) => result.detail)).toEqual(["timed out after 20 s", "redirect count exceeded"]);
  });

  it("reports a thrown value that is not an Error", async () => {
    const fetch: FetchLike = () => Promise.reject("socket hang up");

    const [result] = await checkSources(cite(PAGE), options(fetch));

    expect(result).toMatchObject({ status: "BROKEN", detail: "socket hang up" });
  });

  it("reports a body that fails part way as a broken response", async () => {
    const failing = () =>
      new ReadableStream<Uint8Array>({
        pull(controller) {
          controller.error(networkError("ECONNRESET"));
        },
      });
    const { fetch } = fakeFetch((_url, method) =>
      method === "HEAD" ? reply(405) : { status: 200, url: PDF, headers: new Headers(), body: failing() },
    );

    const [result] = await checkSources(cite(PDF), options(fetch));

    expect(result).toMatchObject({ status: "BROKEN", detail: "ECONNRESET" });
  });
});

describe("checkSources: a host that stops answering", () => {
  const timeout = () => Object.assign(new Error("The operation was aborted due to timeout"), { name: "TimeoutError" });
  const urls = [1, 2, 3, 4, 5].map((n) => `https://example.com/docs/${n}`);

  it("stops requesting a host after three timeouts in a row and reports the rest unchecked", async () => {
    const { fetch, calls } = fakeFetch(() => timeout());

    const results = await checkSources(cite(...urls), options(fetch));

    expect(calls).toHaveLength(12);
    expect(results.map((result) => result.status)).toEqual(["BROKEN", "BROKEN", "BROKEN", "BROKEN", "BROKEN"]);
    expect(results.slice(3).map((result) => result.detail)).toEqual([
      "not requested: the host timed out on 3 URLs in a row",
      "not requested: the host timed out on 3 URLs in a row",
    ]);
  });

  it("starts counting again after an answer", async () => {
    const { fetch } = fakeFetch((url) => (url.endsWith("/3") ? reply(200, { url, contentType: "text/html" }) : timeout()));

    const results = await checkSources(cite(...urls), options(fetch));

    expect(results.map((result) => result.detail)).toEqual([
      "timed out after 30 s",
      "timed out after 30 s",
      "text/html",
      "timed out after 30 s",
      "timed out after 30 s",
    ]);
  });

  it("does not count other network errors as timeouts", async () => {
    const { fetch, calls } = fakeFetch(() => networkError("ECONNRESET"));

    await checkSources(cite(...urls), options(fetch));

    expect(calls).toHaveLength(20);
  });
});

describe("checkSources: pacing and order", () => {
  it("waits between requests to the same host, never before the first one", async () => {
    const { fetch } = fakeFetch((url) => reply(200, { url, contentType: "text/html" }));
    const opts = options(fetch, { concurrency: 1, hostIntervalMs: 1234 });

    await checkSources(cite(PAGE, `${PAGE}-2`, OTHER_HOST_PAGE), opts);

    expect(opts.slept).toEqual([1234]);
  });

  it("checks different hosts in parallel, up to the concurrency limit", async () => {
    let inFlight = 0;
    let peak = 0;
    const fetch: FetchLike = async (url) => {
      inFlight += 1;
      peak = Math.max(peak, inFlight);
      await new Promise((resolve) => setTimeout(resolve, 5));
      inFlight -= 1;
      return reply(200, { url, contentType: "text/html" });
    };
    const urls = ["a", "b", "c", "d"].map((host) => `https://${host}.example.com/page`);

    await checkSources(cite(...urls), options(fetch, { concurrency: 2 }));

    expect(peak).toBe(2);
  });

  it("returns the results sorted by URL and reports each one as it finishes", async () => {
    const { fetch } = fakeFetch((url) => reply(200, { url, contentType: "text/html" }));
    const seen: string[] = [];

    const results = await checkSources(
      cite(OTHER_HOST_PAGE, PAGE),
      options(fetch, { concurrency: 0, onResult: (result) => seen.push(result.url) }),
    );

    expect(results.map((result) => result.url)).toEqual([PAGE, OTHER_HOST_PAGE]);
    expect([...seen].sort()).toEqual([PAGE, OTHER_HOST_PAGE]);
  });

  it("returns an empty list when nothing is cited", async () => {
    const { fetch, calls } = fakeFetch(() => reply(200));

    expect(await checkSources([], options(fetch))).toEqual([]);
    expect(calls).toHaveLength(0);
  });
});

describe("network boundary", () => {
  /** CLAUDE.md non-negotiable 1: the app makes no runtime requests to third parties. */
  it("keeps the source checker out of the app: only scripts import src/lib/sources", () => {
    const srcRoot = path.join(process.cwd(), "src");
    const importers = fs
      .readdirSync(srcRoot, { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile() && /\.(ts|tsx)$/.test(entry.name))
      .map((entry) => path.join(entry.parentPath, entry.name))
      .filter((file) => !file.startsWith(path.join(srcRoot, "lib", "sources")))
      .filter((file) => /["'](?:@\/lib\/|(?:\.\.?\/)+(?:lib\/)?)sources\//.test(fs.readFileSync(file, "utf8")));

    expect(importers).toEqual([]);
  });

  it("never calls the global fetch itself: the script passes it in", () => {
    const dir = path.join(process.cwd(), "src", "lib", "sources");
    const callers = fs
      .readdirSync(dir)
      .filter((name) => /(?<![.\w])fetch\s*\(|globalThis\.fetch/.test(fs.readFileSync(path.join(dir, name), "utf8")));

    expect(callers).toEqual([]);
  });
});
