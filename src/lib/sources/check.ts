import {
  classifyOutcome,
  isConclusive,
  isTransient,
  type Classification,
  type FetchOutcome,
} from "@/lib/sources/classify";
import { hostOf, type CitedUrl } from "@/lib/sources/collect";

/**
 * `npm run check:sources`, step 3: requests each cited URL and classifies the answer.
 *
 * Dev and CI only. The caller passes `fetch` in (scripts/check-sources.ts gives Node's built-in
 * one; tests give a fake), so this module never touches the network on its own. Hosts are
 * checked in parallel up to `concurrency`; requests to one host go one at a time,
 * `hostIntervalMs` apart.
 */

/** The parts of a fetch Response the checker reads. The global Response has them all. */
export interface FetchResponse {
  readonly status: number;
  /** The final URL after redirects; empty when unknown. */
  readonly url: string;
  readonly headers: { get(name: string): string | null };
  readonly body: ReadableStream<Uint8Array> | null;
}

export type FetchLike = (url: string, init: RequestInit) => Promise<FetchResponse>;

export interface CheckOptions {
  readonly fetch: FetchLike;
  readonly sleep: (ms: number) => Promise<void>;
  /** Hosts checked at the same time. */
  readonly concurrency: number;
  /** Gap before each request to a host after its first. */
  readonly hostIntervalMs: number;
  /** Pause before the one retry of a transient failure. */
  readonly retryDelayMs: number;
  /** Per request, body read included. */
  readonly timeoutMs: number;
  /** Generic and anonymous: no name, email or contact URL. */
  readonly userAgent: string;
  readonly onResult?: (result: SourceCheckResult) => void;
}

export type SourceCheckResult = CitedUrl & Classification;

export const SOURCE_CHECK_DEFAULTS = {
  concurrency: 4,
  hostIntervalMs: 1500,
  retryDelayMs: 5000,
  timeoutMs: 30_000,
  userAgent: "Mozilla/5.0 (compatible; ClearSweep-SourceCheck/1.0)",
} as const;

/** How much of a body the ranged GET reads: enough to see a PDF header or an HTML page. */
export const BODY_PREFIX_BYTES = 1024;

const MS_PER_SECOND = 1000;
const ACCEPT = "text/html,application/xhtml+xml,application/pdf;q=0.9,*/*;q=0.8";
const ACCEPT_LANGUAGE = "en-US,en;q=0.8";
const TIMEOUT_ERROR_NAMES: ReadonlySet<string> = new Set(["TimeoutError", "AbortError"]);
/**
 * After this many URLs in a row time out, a host counts as down and its other URLs are reported
 * without a request. Each timed-out URL costs up to four timeouts (HEAD, GET, and both again on
 * retry), so a host that hangs would otherwise outlast the workflow's time limit, and a
 * cancelled job writes no report.
 */
const HOST_TIMEOUT_LIMIT = 3;
const HOST_DOWN: Classification = {
  status: "BROKEN",
  detail: `not requested: the host timed out on ${HOST_TIMEOUT_LIMIT} URLs in a row`,
};

type Method = "HEAD" | "GET";

function requestInit(method: Method, options: CheckOptions): RequestInit {
  const ranged = { "Accept-Encoding": "identity", Range: `bytes=0-${BODY_PREFIX_BYTES - 1}` };
  return {
    method,
    redirect: "follow",
    signal: AbortSignal.timeout(options.timeoutMs),
    headers: {
      Accept: ACCEPT,
      "Accept-Language": ACCEPT_LANGUAGE,
      "User-Agent": options.userAgent,
      ...(method === "GET" ? ranged : {}),
    },
  };
}

/** Reads up to `maxBytes`, then cancels the rest: a server may ignore Range and send it all. */
async function readPrefix(body: ReadableStream<Uint8Array> | null, maxBytes: number): Promise<string | null> {
  if (body === null) return null;
  const reader = body.getReader();
  const chunks: Uint8Array[] = [];
  let length = 0;
  while (length < maxBytes) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    length += value.byteLength;
  }
  await reader.cancel();
  const joined = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    joined.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder("latin1").decode(joined.subarray(0, maxBytes));
}

/** A HEAD answer has no body to read; release whatever the runtime attached. */
async function discard(body: ReadableStream<Uint8Array> | null): Promise<null> {
  await body?.cancel();
  return null;
}

function errorName(error: unknown): string {
  return typeof error === "object" && error !== null && "name" in error ? String(error.name) : "";
}

/** Node's fetch wraps DNS, TLS and socket errors as "fetch failed" with the code on `cause`. */
function describeFetchError(error: unknown): string {
  if (!(error instanceof Error)) return String(error);
  const cause: unknown = error.cause;
  const code: unknown = typeof cause === "object" && cause !== null && "code" in cause ? cause.code : undefined;
  if (typeof code === "string") return code;
  return cause instanceof Error ? cause.message : error.message;
}

async function request(url: string, method: Method, send: FetchLike, options: CheckOptions): Promise<FetchOutcome> {
  try {
    const response = await send(url, requestInit(method, options));
    const bodyPrefix =
      method === "GET" ? await readPrefix(response.body, BODY_PREFIX_BYTES) : await discard(response.body);
    return {
      kind: "response",
      status: response.status,
      finalUrl: response.url === "" ? url : response.url,
      contentType: response.headers.get("content-type"),
      bodyPrefix,
    };
  } catch (error) {
    if (TIMEOUT_ERROR_NAMES.has(errorName(error))) {
      return { kind: "error", reason: `timed out after ${options.timeoutMs / MS_PER_SECOND} s`, timedOut: true };
    }
    return { kind: "error", reason: describeFetchError(error) };
  }
}

/** HEAD first; when that does not settle it (refused, failed, not the expected document), a ranged GET. */
async function probeOnce(url: string, send: FetchLike, options: CheckOptions) {
  const head = await request(url, "HEAD", send, options);
  const headResult = classifyOutcome(url, head);
  if (isConclusive(headResult)) return { outcome: head, classification: headResult };
  const get = await request(url, "GET", send, options);
  return { outcome: get, classification: classifyOutcome(url, get) };
}

interface Probe {
  readonly outcome: FetchOutcome;
  readonly classification: Classification;
}

/** One retry, after a pause, when the first answer looks transient. */
async function probe(url: string, send: FetchLike, options: CheckOptions): Promise<Probe> {
  const first = await probeOnce(url, send, options);
  if (!isTransient(first.outcome)) return first;
  await options.sleep(options.retryDelayMs);
  return probeOnce(url, send, options);
}

function timedOut(outcome: FetchOutcome): boolean {
  return outcome.kind === "error" && outcome.timedOut === true;
}

/** A fetch for one host that waits `hostIntervalMs` before every request after the first. */
function pacedFetch(options: CheckOptions): FetchLike {
  let requests = 0;
  return async (url, init) => {
    if (requests > 0) await options.sleep(options.hostIntervalMs);
    requests += 1;
    return options.fetch(url, init);
  };
}

async function checkHost(group: readonly CitedUrl[], options: CheckOptions): Promise<SourceCheckResult[]> {
  const send = pacedFetch(options);
  const results: SourceCheckResult[] = [];
  let timeoutsInRow = 0;
  for (const cited of group) {
    const checked = timeoutsInRow >= HOST_TIMEOUT_LIMIT ? null : await probe(cited.url, send, options);
    if (checked !== null) timeoutsInRow = timedOut(checked.outcome) ? timeoutsInRow + 1 : 0;
    const result = { ...cited, ...(checked?.classification ?? HOST_DOWN) };
    options.onResult?.(result);
    results.push(result);
  }
  return results;
}

/** Groups URLs by host, largest group first, so the longest queue starts at once. */
function groupByHost(cited: readonly CitedUrl[]): readonly (readonly CitedUrl[])[] {
  const hosts = [...new Set(cited.map((entry) => hostOf(entry.url)))];
  return hosts
    .map((host) => cited.filter((entry) => hostOf(entry.url) === host))
    .sort((a, b) => b.length - a.length);
}

async function runPool<T, R>(items: readonly T[], size: number, work: (item: T) => Promise<R>): Promise<R[]> {
  const queue = [...items];
  const results: R[] = [];
  const worker = async () => {
    for (let item = queue.shift(); item !== undefined; item = queue.shift()) results.push(await work(item));
  };
  await Promise.all(Array.from({ length: Math.max(1, size) }, worker));
  return results;
}

/** Checks every cited URL. Results come back sorted by URL, whatever order they finished in. */
export async function checkSources(
  cited: readonly CitedUrl[],
  options: CheckOptions,
): Promise<readonly SourceCheckResult[]> {
  const perHost = await runPool(groupByHost(cited), options.concurrency, (group) => checkHost(group, options));
  return perHost.flat().sort((a, b) => (a.url < b.url ? -1 : a.url > b.url ? 1 : 0));
}
