/**
 * Dev-only source downloads (docs/CONTENT-WORKFLOW.md), used by scripts/fetch-source.ts and never
 * by the app. Downloads are untrusted data: they are saved under a git-ignored folder with an inert
 * extension chosen here (never one taken from the server or the URL), never overwritten, never
 * executed, and never committed.
 */
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { isHttpsUrl } from "@/schemas/source";

/** Git-ignored download folder, relative to the repository root. */
export const SOURCES_DIR = ".sources";
/** Owner's manuals run to tens of megabytes; anything far larger is not a manual. */
export const MAX_SOURCE_BYTES = 200 * 1024 * 1024;
export const FETCH_TIMEOUT_MS = 120_000;
const NAME_MAX_CHARS = 80;
const FALLBACK_NAME = "source";
/** Generic client name: no personal or machine details. */
const USER_AGENT = "Mozilla/5.0 (compatible; ClearSweep source fetcher)";
const PDF_SIGNATURE = "%PDF-";
const MAX_REDIRECTS = 5;
const REDIRECT_STATUSES: ReadonlySet<number> = new Set([301, 302, 303, 307, 308]);
/** Names Windows reserves for devices, whatever the extension. */
const WINDOWS_DEVICE_NAME = /^(con|prn|aux|nul|com\d|lpt\d)$/;

export type SourceKind = "pdf" | "html" | "text" | "binary";

const EXTENSIONS: Readonly<Record<SourceKind, string>> = { pdf: ".pdf", html: ".html", text: ".txt", binary: ".bin" };

export type Fetcher = (input: string, init: RequestInit) => Promise<Response>;

export interface DownloadedSource {
  /** The URL asked for: the one to cite, if the document is the right one. */
  readonly url: string;
  /** Where redirects ended. */
  readonly finalUrl: string;
  readonly contentType: string | null;
  readonly kind: SourceKind;
  readonly bytes: Uint8Array;
  readonly size: number;
  readonly sha256: string;
  /** Local calendar date of the download, for a citation's accessedDate. */
  readonly accessedDate: string;
}

export interface DownloadOptions {
  readonly fetchImpl?: Fetcher;
  readonly now?: Date;
  readonly maxBytes?: number;
}

/** The URL to download: https only, with a host, no credentials and no surrounding spaces. */
export function parseSourceUrl(value: string): URL {
  if (!isHttpsUrl(value)) {
    throw new Error("the source URL must be https:// with a host, no credentials and no surrounding spaces");
  }
  return new URL(value);
}

/** The PDF signature decides first; otherwise only HTML and plain text are named, the rest is inert binary. */
export function detectSourceKind(bytes: Uint8Array, contentType: string | null): SourceKind {
  const head = new TextDecoder("latin1").decode(bytes.subarray(0, PDF_SIGNATURE.length));
  if (head === PDF_SIGNATURE) return "pdf";
  const mediaType = (contentType ?? "").split(";")[0]?.trim().toLowerCase() ?? "";
  if (mediaType === "text/html" || mediaType === "application/xhtml+xml") return "html";
  if (mediaType === "text/plain") return "text";
  return "binary";
}

function decodeSegment(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment; // malformed escapes: sanitizing makes the raw segment safe anyway
  }
}

/** A lowercase `[a-z0-9_-]` stem from the requested name or the URL's last segment, plus the kind's extension. */
export function sourceFileName(url: URL, requested: string | undefined, kind: SourceKind): string {
  const segment = url.pathname.split("/").filter((part) => part !== "").at(-1) ?? "";
  const raw = requested ?? decodeSegment(segment);
  const stem = path
    .basename(raw.replaceAll("\\", "/"))
    .replace(/\.[^.]*$/, "")
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/^[-_]+|[-_]+$/g, "")
    .slice(0, NAME_MAX_CHARS);
  if (stem === "") return `${FALLBACK_NAME}${EXTENSIONS[kind]}`;
  return `${WINDOWS_DEVICE_NAME.test(stem) ? `${FALLBACK_NAME}-${stem}` : stem}${EXTENSIONS[kind]}`;
}

function localDate(now: Date): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

const tooLarge = (maxBytes: number) => new Error(`the response is over the ${maxBytes}-byte limit`);

/** Reads the body, stopping as soon as it passes `maxBytes`. */
async function readCapped(response: Response, maxBytes: number): Promise<Uint8Array> {
  const declared = Number(response.headers.get("content-length") ?? Number.NaN);
  if (Number.isFinite(declared) && declared > maxBytes) throw tooLarge(maxBytes);
  if (response.body === null) return new Uint8Array();
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (let chunk = await reader.read(); !chunk.done; chunk = await reader.read()) {
    total += chunk.value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      throw tooLarge(maxBytes);
    }
    chunks.push(chunk.value);
  }
  return Buffer.concat(chunks);
}

/**
 * Requests `url`, following redirects one hop at a time so that every hop is checked for https
 * before it is requested: nothing is ever sent in cleartext.
 */
async function fetchOverHttps(url: URL, fetchImpl: Fetcher, signal: AbortSignal): Promise<{ response: Response; finalUrl: URL }> {
  let current = url;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    const response = await fetchImpl(current.href, { redirect: "manual", headers: { "user-agent": USER_AGENT }, signal });
    if (!REDIRECT_STATUSES.has(response.status)) return { response, finalUrl: current };
    await response.body?.cancel();
    const location = response.headers.get("location");
    if (location === null) throw new Error(`HTTP ${response.status} without a Location header for ${current.href}`);
    const next = new URL(location, current);
    if (next.protocol !== "https:") throw new Error(`${current.href} redirects to a non-https URL`);
    current = next;
  }
  throw new Error(`more than ${MAX_REDIRECTS} redirects from ${url.href}`);
}

/** Downloads one source document. Throws on an HTTP error, a non-https redirect or an oversized body. */
export async function downloadSource(url: URL, options: DownloadOptions = {}): Promise<DownloadedSource> {
  const { fetchImpl = fetch, now = new Date(), maxBytes = MAX_SOURCE_BYTES } = options;
  const { response, finalUrl } = await fetchOverHttps(url, fetchImpl, AbortSignal.timeout(FETCH_TIMEOUT_MS));
  if (!response.ok) throw new Error(`HTTP ${response.status} for ${finalUrl.href}`);
  const bytes = await readCapped(response, maxBytes);
  const contentType = response.headers.get("content-type");
  return {
    url: url.href,
    finalUrl: finalUrl.href,
    contentType,
    kind: detectSourceKind(bytes, contentType),
    bytes,
    size: bytes.byteLength,
    sha256: createHash("sha256").update(bytes).digest("hex"),
    accessedDate: localDate(now),
  };
}

/**
 * Writes the download and a `<file>.source.json` provenance sidecar (URL, date, type, size, SHA-256).
 * Never overwrites: an earlier download may already back checked quotes.
 */
export function saveSource(dir: string, fileName: string, source: DownloadedSource): { file: string; sidecar: string } {
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, fileName);
  const sidecar = `${file}.source.json`;
  const { bytes, ...provenance } = source;
  writeNew(file, bytes);
  try {
    writeNew(sidecar, `${JSON.stringify(provenance, null, 2)}\n`);
  } catch (error) {
    fs.rmSync(file); // no download without its provenance
    throw error;
  }
  return { file, sidecar };
}

function writeNew(file: string, data: Uint8Array | string): void {
  try {
    fs.writeFileSync(file, data, { flag: "wx" });
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "EEXIST") {
      throw new Error(`${file} already exists: give the new download another name, or delete the old one first`);
    }
    throw error;
  }
}
