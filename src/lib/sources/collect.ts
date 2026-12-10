import type { RawContentFile } from "@/lib/content/types";

/**
 * `npm run check:sources`, step 1: every https URL that content cites as a source.
 *
 * Dev and CI only. Nothing in the app imports this folder (tests/sources/check.test.ts checks
 * that), so the exported site still makes no requests to third parties.
 */

/** Top-level content folders whose files cite sources (docs/SCHEMA.md). */
const SOURCE_FOLDERS: readonly string[] = ["baselines/", "platforms/", "vehicles/"];
/** Keys holding one source object (`source`) or a list of them. */
const SINGLE_SOURCE_KEY = "source";
const SOURCE_LIST_KEYS: ReadonlySet<string> = new Set(["additionalSources", "identitySources"]);
const HTTPS_PREFIX = "https://";

/** A cited URL and every content file that cites it, each once, in path order. */
export interface CitedUrl {
  readonly url: string;
  readonly citedIn: readonly string[];
}

function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** `https://` with a host. The schema (V5) enforces this too; anything else is not checkable. */
function isHttpsUrl(value: unknown): value is string {
  if (typeof value !== "string" || !value.startsWith(HTTPS_PREFIX)) return false;
  try {
    return new URL(value).hostname !== "";
  } catch {
    return false;
  }
}

function urlOf(source: unknown): string[] {
  return isRecord(source) && isHttpsUrl(source.url) ? [source.url] : [];
}

function citationsAt(key: string, value: unknown): string[] {
  if (key === SINGLE_SOURCE_KEY) return urlOf(value);
  if (SOURCE_LIST_KEYS.has(key) && Array.isArray(value)) return value.flatMap(urlOf);
  return [];
}

/** Every citation URL anywhere in a JSON value: voids sit at different depths per file type. */
function citationsIn(value: unknown): string[] {
  if (Array.isArray(value)) return value.flatMap(citationsIn);
  if (!isRecord(value)) return [];
  return Object.entries(value).flatMap(([key, child]) => [...citationsAt(key, child), ...citationsIn(child)]);
}

/** The URLs cited in baselines, platforms and vehicles, deduplicated and sorted, with their files. */
export function collectSourceUrls(files: readonly RawContentFile[]): readonly CitedUrl[] {
  const pairs = files
    .filter((file) => SOURCE_FOLDERS.some((folder) => file.relPath.startsWith(folder)))
    .flatMap((file) => citationsIn(file.data).map((url) => ({ url, relPath: file.relPath })));
  const urls = [...new Set(pairs.map((pair) => pair.url))].sort();
  return urls.map((url) => ({
    url,
    citedIn: [...new Set(pairs.filter((pair) => pair.url === url).map((pair) => pair.relPath))].sort(),
  }));
}

/** The URL's host name, lower case; empty for a value that does not parse. */
export function hostOf(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return "";
  }
}
