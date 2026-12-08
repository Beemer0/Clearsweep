import fs from "node:fs";
import path from "node:path";

/** Every file under `dir`, recursively, as absolute paths. */
export function listFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? listFiles(full) : [full];
  });
}

/** Every file of a static export; fails when the export has not been built. */
export function listExportFiles(outDir: string): string[] {
  if (!fs.existsSync(outDir)) throw new Error(`static export not found at ${outDir}; run npm run build first`);
  return listFiles(outDir);
}

/** A path relative to `root`, with forward slashes on every platform. */
export function toPosixRelative(root: string, file: string): string {
  return path.relative(root, file).split(path.sep).join("/");
}
