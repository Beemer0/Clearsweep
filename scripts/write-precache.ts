/**
 * `postbuild` (last step): writes the precache manifest, the list of every exported file, into
 * out/sw.js, then checks it. `--check` (npm run check:offline) only checks an existing export, so a
 * deploy pipeline can verify the output it is about to publish. See src/lib/build/precache.ts.
 */
import path from "node:path";
import { applyPrecacheManifest, checkPrecacheManifest } from "../src/lib/build/precache";

const outDir = path.resolve(process.cwd(), "out");

function check(): string {
  const problems = checkPrecacheManifest(outDir);
  if (problems.length > 0) throw new Error(`precache manifest check failed:\n${problems.join("\n")}`);
  return "Precache manifest in out/sw.js lists every exported file\n";
}

try {
  const message = process.argv.includes("--check")
    ? check()
    : `Precache manifest written to out/sw.js: ${applyPrecacheManifest(outDir)} file(s) for offline use\n`;
  process.stdout.write(message);
} catch (error) {
  process.stderr.write(`write-precache: ${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
}
