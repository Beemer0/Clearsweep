import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { listFiles, toPosixRelative } from "./files";

/**
 * Next.js writes its build ID into every exported page, and by default makes up a new one for each
 * build. Then no page is ever the same twice, and an update downloads the whole site again. This ID
 * comes from the code instead (sources, dependencies, build settings, base path): a page is exported
 * byte for byte as before unless the code or its own content changed, and public/sw.js keeps it.
 *
 * It must change with the code: the browser compares it to tell that a page belongs to other scripts.
 * It need not change with the content: a page lists its own scripts, and their names are hashes.
 */

const SOURCE_FOLDER = "src";
const BUILD_FILES = ["package-lock.json", "next.config.ts"] as const;
const ID_LENGTH = 16;
/** The ID names a folder of scripts, and ad blockers look for "ad" in addresses. Next.js avoids it in its own IDs too. */
const withoutAd = (id: string) => id.replaceAll("ad", "ag");

export function codeBuildId(root: string, basePath: string): string {
  const files = [...listFiles(path.join(root, SOURCE_FOLDER)), ...BUILD_FILES.map((file) => path.join(root, file))];
  const named = files.map((file) => ({ file, name: toPosixRelative(root, file) })).sort((a, b) => (a.name < b.name ? -1 : 1));
  const hash = createHash("sha256").update(`${basePath}\0`);
  for (const { file, name } of named) hash.update(`${name}\0`).update(createHash("sha256").update(fs.readFileSync(file)).digest());
  return withoutAd(hash.digest("hex").slice(0, ID_LENGTH));
}
