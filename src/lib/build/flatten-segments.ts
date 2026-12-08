import fs from "node:fs";
import path from "node:path";

/**
 * Works around a Next.js static-export bug on Windows: per-segment prefetch files are written
 * as nested folders (`__next.baselines/$d$bodyType/__PAGE__.txt`) instead of one dot-joined
 * file (`__next.baselines.$d$bodyType.__PAGE__.txt`), which the client router requests.
 * Without the flat file, client-side navigation to nested routes renders an empty page.
 * On Linux the export is already flat and this is a no-op.
 */

const SEGMENT_DIR_PREFIX = "__next.";

function listFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? listFiles(full) : [full];
  });
}

function findSegmentDirs(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    if (!entry.isDirectory()) return [];
    const full = path.join(dir, entry.name);
    return entry.name.startsWith(SEGMENT_DIR_PREFIX) ? [full] : findSegmentDirs(full);
  });
}

/** Moves every file under a `__next.*` folder to a dot-joined name beside it. Returns how many moved. */
export function flattenSegmentDirs(outDir: string): number {
  if (!fs.existsSync(outDir)) return 0;
  let moved = 0;
  for (const segmentDir of findSegmentDirs(outDir)) {
    const routeDir = path.dirname(segmentDir);
    for (const file of listFiles(segmentDir)) {
      const relative = path.relative(routeDir, file).split(path.sep).join(".");
      fs.renameSync(file, path.join(routeDir, relative));
      moved += 1;
    }
    fs.rmSync(segmentDir, { recursive: true, force: true });
  }
  return moved;
}
