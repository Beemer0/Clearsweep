/**
 * `npm run check:sources`: checks that every https source URL cited in content/ (baselines,
 * platforms, vehicles) still serves the document it cites.
 *
 *   npm run check:sources                                  # report on stdout, progress on stderr
 *   npm run check:sources -- --report sources-report.txt   # also write the report to a file
 *
 * Exits 1 when any URL is BROKEN or STUB. REDIRECTED and BLOCKED URLs need a manual check but do
 * not fail the run. Dev and CI only (the weekly .github/workflows/sources.yml runs it): the
 * exported app never makes these requests. It never edits content/: a replacement URL comes
 * from the maintainer, under CLAUDE.md's data integrity protocol.
 */
import fs from "node:fs";
import path from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { parseArgs } from "node:util";
import { readContentFiles } from "../src/lib/content/read";
import { SOURCE_CHECK_DEFAULTS, checkSources, type SourceCheckResult } from "../src/lib/sources/check";
import { collectSourceUrls, type CitedUrl } from "../src/lib/sources/collect";
import { formatSourceReport, sourceCheckExitCode } from "../src/lib/sources/report";

const CONTENT_DIR = "content";
const PROGRESS_EVERY = 25;

function readCitedUrls(): readonly CitedUrl[] | null {
  const { files, errors } = readContentFiles(path.resolve(process.cwd(), CONTENT_DIR));
  errors.forEach((issue) => process.stderr.write(`${CONTENT_DIR}/${issue.file}: ${issue.message}\n`));
  if (errors.length > 0) return null;
  return collectSourceUrls(files).map((entry) => ({
    ...entry,
    citedIn: entry.citedIn.map((file) => `${CONTENT_DIR}/${file}`),
  }));
}

/** Non-OK results as they come, and a running count, so a long run shows it is alive. */
function progressReporter(total: number): (result: SourceCheckResult) => void {
  let checked = 0;
  return (result) => {
    checked += 1;
    if (result.status !== "OK") process.stderr.write(`  ${result.status}  ${result.url}\n`);
    if (checked % PROGRESS_EVERY === 0 || checked === total) process.stderr.write(`  ${checked}/${total} checked\n`);
  };
}

async function main(): Promise<number> {
  const { values } = parseArgs({ options: { report: { type: "string" } } });
  const cited = readCitedUrls();
  if (cited === null) return 1;
  process.stderr.write(`Checking ${cited.length} source URLs…\n`);
  const results = await checkSources(cited, {
    ...SOURCE_CHECK_DEFAULTS,
    fetch,
    sleep: (ms) => sleep(ms),
    onResult: progressReporter(cited.length),
  });
  const report = `${formatSourceReport(results).join("\n")}\n`;
  process.stdout.write(report);
  if (values.report !== undefined) fs.writeFileSync(values.report, report);
  return sourceCheckExitCode(results);
}

main().then(
  (code) => {
    process.exitCode = code;
  },
  (error: unknown) => {
    process.stderr.write(`check:sources failed: ${error instanceof Error ? (error.stack ?? error.message) : String(error)}\n`);
    process.exitCode = 1;
  },
);
