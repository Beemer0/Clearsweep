/**
 * `postbuild`: writes a per-page Content-Security-Policy `<meta>` into every exported HTML file,
 * then checks every page. `--check` (npm run check:csp) only checks an existing export, so a
 * deploy pipeline can verify the output it is about to publish. See src/lib/build/csp.ts.
 */
import path from "node:path";
import { applyContentSecurityPolicy, checkExportPolicies } from "../src/lib/build/csp";

const outDir = path.resolve(process.cwd(), "out");

function check(): string {
  const problems = checkExportPolicies(outDir);
  if (problems.length > 0) throw new Error(`Content-Security-Policy check failed:\n${problems.join("\n")}`);
  return "Content-Security-Policy present and complete on every page in out/\n";
}

try {
  const message = process.argv.includes("--check")
    ? check()
    : `Content-Security-Policy written to ${applyContentSecurityPolicy(outDir)} page(s) in out/\n`;
  process.stdout.write(message);
} catch (error) {
  process.stderr.write(`inject-csp: ${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
}
