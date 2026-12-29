/**
 * `npm run check:recalls`: asks NHTSA's public recalls API about every profiled vehicle and lists
 * the recalls that bear on inspecting one (high voltage, fire, airbags, fuel).
 *
 *   npm run check:recalls                                      # every profile, about 10 minutes
 *   npm run check:recalls -- --make jeep --model wrangler      # registry slugs; either or both
 *   npm run check:recalls -- --report recalls-report.txt       # also write the report to a file
 *
 * Exits 1 when a question could not be answered or nothing matches the filters; finding recalls
 * is not a failure. Dev only: the exported app never makes these requests. It never edits
 * content/: a maintainer checks each recall in its Part 573 report first (CLAUDE.md, data
 * integrity protocol).
 */
import fs from "node:fs";
import path from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { parseArgs } from "node:util";
import { readContentFiles } from "../src/lib/content/read";
import { validateContent } from "../src/lib/content/validate";
import { RECALL_CHECK_DEFAULTS, checkRecalls } from "../src/lib/recalls/check";
import { citedCampaigns, formatRecallReport, recallCheckExitCode } from "../src/lib/recalls/report";
import { recallTargets } from "../src/lib/recalls/targets";

const CONTENT_DIR = "content";
const PROGRESS_EVERY = 25;

function readContent() {
  const { files, errors, warnings } = readContentFiles(path.resolve(process.cwd(), CONTENT_DIR));
  const { content } = validateContent(files, errors, warnings);
  if (content === null || content.registry === null) throw new Error("content/ is not valid: run npm run validate:content");
  return { files, profiles: content.vehicles.map(({ data }) => data), registry: content.registry.data };
}

function showProgress(asked: number, total: number): void {
  if (asked % PROGRESS_EVERY === 0 || asked === total) process.stderr.write(`  ${asked}/${total} asked\n`);
}

async function main(): Promise<number> {
  const { values } = parseArgs({ options: { make: { type: "string" }, model: { type: "string" }, report: { type: "string" } } });
  const { files, profiles, registry } = readContent();
  const targets = recallTargets(profiles, registry, { currentYear: new Date().getFullYear(), make: values.make, model: values.model });
  if (targets.length === 0) {
    process.stderr.write("No vehicle profile matches. --make and --model take the slugs in content/registry/makes.json.\n");
    return 1;
  }
  process.stderr.write(`Asking NHTSA about ${targets.length} vehicle profiles…\n`);
  const result = await checkRecalls(targets, { ...RECALL_CHECK_DEFAULTS, fetch, sleep: (ms) => sleep(ms), onAnswer: showProgress });
  const report = `${formatRecallReport(result, { targets, cited: citedCampaigns(files) }).join("\n")}\n`;
  process.stdout.write(report);
  if (values.report !== undefined) fs.writeFileSync(values.report, report);
  return recallCheckExitCode(result, targets);
}

main().then(
  (code) => {
    process.exitCode = code;
  },
  (error: unknown) => {
    process.stderr.write(`check:recalls failed: ${error instanceof Error ? (error.stack ?? error.message) : String(error)}\n`);
    process.exitCode = 1;
  },
);
