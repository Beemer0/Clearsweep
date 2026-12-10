import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import { listExportFiles, toPosixRelative } from "@/lib/build/files";

/**
 * `postbuild`: writes the precache manifest (every served file of the export) into the exported
 * service worker.
 *
 * The worker caches exactly this list when it installs and never caches a page because it was
 * opened, so the offline copy is the same on every device and records nothing about which
 * vehicles were viewed. Each file carries its SHA-256 integrity, so a truncated, altered or
 * other-version download fails the install instead of being kept. The revision is a hash of every
 * listed file: it names the worker's cache, and because it changes sw.js whenever any file
 * changes, browsers notice each new data version.
 */

export const PRECACHE_MARKER = "/* @precache-manifest */";
export const SERVICE_WORKER_FILE = "sw.js";

const INDEX_FILE = "index.html";
const REVISION_LENGTH = 16;
/** The marker, then the unbuilt placeholder (`null`) or a one-line manifest, ending its statement and line. */
const MANIFEST_SLOT = /\/\* @precache-manifest \*\/ (null|\{[^\n]*\});$/gm;
/**
 * Path segments a browser requests exactly as written. Anything else (spaces, #, ?, brackets,
 * non-ASCII) could be requested under a different URL than the one cached, so it fails the build.
 */
const SAFE_SEGMENT = /^[A-Za-z0-9._~$-]+$/;
/**
 * Files a host may not serve as-is at their own URL: host configuration (read, never served) and
 * 404.html (some hosts answer a direct request with a 404 status or a redirect). Precaching any of
 * them would fail every install. Offline, the worker has its own page for unknown addresses.
 * robots.txt and sitemap.xml are for crawlers: no page uses them, so caching them wastes requests.
 */
const NOT_PRECACHED: ReadonlySet<string> = new Set(["_headers", "_redirects", "404.html", "robots.txt", "sitemap.xml"]);
/**
 * Top-level folders a trailingSlash export also writes for the not-found page (`404/index.html`,
 * `_not-found/` with its RSC files). The app never links to them, so they are left out like 404.html.
 */
const NOT_PRECACHED_FOLDERS: ReadonlySet<string> = new Set(["404", "_not-found"]);

const PrecacheFileSchema = z
  .object({ url: z.string(), integrity: z.string().regex(/^sha256-[A-Za-z0-9+/]{43}=$/) })
  .strict();

const PrecacheManifestSchema = z
  .object({
    revision: z.string().regex(new RegExp(`^[0-9a-f]{${REVISION_LENGTH}}$`)),
    files: z.array(PrecacheFileSchema),
  })
  .strict();

export type PrecacheManifest = z.infer<typeof PrecacheManifestSchema>;
type PrecacheFile = PrecacheManifest["files"][number];

/** The URL (relative to the worker's scope) a browser requests for an exported file. */
export function precacheUrl(relativePath: string): string {
  if (!relativePath.split("/").every((segment) => SAFE_SEGMENT.test(segment))) {
    throw new Error(`file name not safe for a precache URL: ${relativePath} (use letters, digits and . _ ~ $ - only)`);
  }
  const isIndex = relativePath === INDEX_FILE || relativePath.endsWith(`/${INDEX_FILE}`);
  return isIndex ? relativePath.slice(0, -INDEX_FILE.length) : relativePath;
}

function isPrecached(relativePath: string): boolean {
  if (relativePath === SERVICE_WORKER_FILE || NOT_PRECACHED.has(relativePath)) return false;
  const segments = relativePath.split("/");
  if (segments.length > 1 && NOT_PRECACHED_FOLDERS.has(segments[0] ?? "")) return false;
  return !segments.some((segment) => segment.startsWith("."));
}

function exportFiles(outDir: string): PrecacheFile[] {
  return listExportFiles(outDir)
    .map((file) => ({ file, relative: toPosixRelative(outDir, file) }))
    .filter(({ relative }) => isPrecached(relative))
    .map(({ file, relative }) => ({
      url: precacheUrl(relative),
      integrity: `sha256-${createHash("sha256").update(fs.readFileSync(file)).digest("base64")}`,
    }))
    .sort((a, b) => (a.url < b.url ? -1 : a.url > b.url ? 1 : 0));
}

function revisionOf(files: readonly PrecacheFile[]): string {
  const hash = createHash("sha256");
  for (const { url, integrity } of files) hash.update(`${url}\0${integrity}\n`);
  return hash.digest("hex").slice(0, REVISION_LENGTH);
}

/** Every served file of the export except the worker itself, sorted, with integrity and a revision. */
export function buildPrecacheManifest(outDir: string): PrecacheManifest {
  const files = exportFiles(outDir);
  return { revision: revisionOf(files), files };
}

/** Writes the manifest into the worker's placeholder (or over an earlier manifest). */
export function injectPrecacheManifest(source: string, manifest: PrecacheManifest): string {
  const slots = [...source.matchAll(MANIFEST_SLOT)].length;
  if (slots !== 1) {
    throw new Error(`expected one "${PRECACHE_MARKER} null;" placeholder ending its line in ${SERVICE_WORKER_FILE}, found ${slots}`);
  }
  const value = JSON.stringify({
    revision: manifest.revision,
    files: manifest.files.map(({ url, integrity }) => ({ url, integrity })),
  });
  return source.replace(MANIFEST_SLOT, () => `${PRECACHE_MARKER} ${value};`);
}

/** The manifest written into a worker; undefined when it is unbuilt or malformed. */
export function readPrecacheManifest(source: string): PrecacheManifest | undefined {
  const slots = [...source.matchAll(MANIFEST_SLOT)];
  const [slot] = slots;
  if (slots.length !== 1 || slot?.[1] === undefined || slot[1] === "null") return undefined;
  try {
    const parsed = PrecacheManifestSchema.safeParse(JSON.parse(slot[1]));
    return parsed.success ? parsed.data : undefined;
  } catch {
    return undefined;
  }
}

function readWorker(outDir: string): string | undefined {
  const file = path.join(outDir, SERVICE_WORKER_FILE);
  return fs.existsSync(file) ? fs.readFileSync(file, "utf8") : undefined;
}

/** What is wrong with the exported worker's manifest; empty when it lists exactly the served files. */
export function checkPrecacheManifest(outDir: string): string[] {
  const current = buildPrecacheManifest(outDir);
  const worker = readWorker(outDir);
  if (worker === undefined) return [`${SERVICE_WORKER_FILE} not found in the export`];
  const embedded = readPrecacheManifest(worker);
  if (embedded === undefined) return [`${SERVICE_WORKER_FILE} has no precache manifest; run npm run build`];

  const listed = new Set(embedded.files.map((file) => file.url));
  const exported = new Set(current.files.map((file) => file.url));
  const differences = [
    ...[...exported].filter((url) => !listed.has(url)).map((url) => `not in the precache manifest: /${url}`),
    ...[...listed].filter((url) => !exported.has(url)).map((url) => `in the precache manifest but not exported: /${url}`),
  ];
  if (differences.length > 0) return differences;
  return embedded.revision === current.revision
    ? []
    : ["precache revision is stale: exported files changed after it was written; run npm run build"];
}

/** Writes the manifest into the exported worker, then checks it. Returns how many files it lists. */
export function applyPrecacheManifest(outDir: string): number {
  const manifest = buildPrecacheManifest(outDir);
  const worker = readWorker(outDir);
  if (worker === undefined) throw new Error(`${SERVICE_WORKER_FILE} not found in the export`);
  fs.writeFileSync(path.join(outDir, SERVICE_WORKER_FILE), injectPrecacheManifest(worker, manifest));
  const problems = checkPrecacheManifest(outDir);
  if (problems.length > 0) throw new Error(`precache manifest check failed:\n${problems.join("\n")}`);
  return manifest.files.length;
}
