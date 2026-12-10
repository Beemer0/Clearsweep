import type { SourceCheckResult } from "@/lib/sources/check";
import { SOURCE_STATUSES, isFailing, type SourceStatus } from "@/lib/sources/classify";
import { hostOf } from "@/lib/sources/collect";

/**
 * `npm run check:sources`, step 4: the plain-text report (counts by status and by host, then
 * every URL that is not OK with the files citing it) and the exit code.
 */

const STATUS_NOTES: Readonly<Record<SourceStatus, string>> = {
  OK: "",
  REDIRECTED: "moved: confirm the new address serves the same document",
  BLOCKED: "refused a scripted request: check by hand",
  STUB: "fails: a web page where the PDF should be",
  BROKEN: "fails: gone or unreachable",
};
/** The failing statuses first, then the ones a person should look at. */
const NOT_OK_ORDER: readonly SourceStatus[] = ["BROKEN", "STUB", "REDIRECTED", "BLOCKED"];
const COLUMN_GAP = "  ";
/** Content always cites sources, so finding none means the layout or the collector broke. */
const EMPTY_RUN = "FAIL: no source URLs found in content/. Check the content layout and collectSourceUrls.";

type Align = "left" | "right";

function plural(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? "" : "s"}`;
}

function countOf(results: readonly SourceCheckResult[], status: SourceStatus): number {
  return results.filter((result) => result.status === status).length;
}

function formatTable(rows: readonly (readonly string[])[], align: readonly Align[]): string[] {
  const widths = align.map((_, column) => Math.max(...rows.map((row) => (row[column] ?? "").length)));
  return rows.map((row) =>
    align
      .map((side, column) => {
        const cell = row[column] ?? "";
        const width = widths[column] ?? 0;
        return side === "left" ? cell.padEnd(width) : cell.padStart(width);
      })
      .join(COLUMN_GAP)
      .trimEnd(),
  );
}

function statusTable(results: readonly SourceCheckResult[]): string[] {
  const rows = SOURCE_STATUSES.map((status) => [status, String(countOf(results, status)), STATUS_NOTES[status]]);
  return formatTable([["Status", "URLs", ""], ...rows], ["left", "right", "left"]);
}

function hostTable(results: readonly SourceCheckResult[]): string[] {
  const hosts = [...new Set(results.map((result) => hostOf(result.url)))].sort();
  const rows = hosts.map((host) => {
    const onHost = results.filter((result) => hostOf(result.url) === host);
    return [host, ...SOURCE_STATUSES.map((status) => String(countOf(onHost, status)))];
  });
  return formatTable([["Host", ...SOURCE_STATUSES], ...rows], ["left", ...SOURCE_STATUSES.map((): Align => "right")]);
}

function notOkList(results: readonly SourceCheckResult[]): string[] {
  const notOk = NOT_OK_ORDER.flatMap((status) => results.filter((result) => result.status === status));
  if (notOk.length === 0) return [];
  const entries = notOk.flatMap((result) => [
    "",
    `${result.status}  ${result.url}`,
    `  ${result.detail}`,
    ...result.citedIn.map((file) => `  cited in ${file}`),
  ]);
  return [`Not OK (${notOk.length}):`, ...entries];
}

function verdict(results: readonly SourceCheckResult[]): string {
  if (results.length === 0) return EMPTY_RUN;
  const failing = results.filter((result) => isFailing(result.status)).length;
  if (failing > 0) {
    return `FAIL: ${failing === 1 ? "1 URL is" : `${failing} URLs are`} BROKEN or STUB. A replacement URL must come from the maintainer (CLAUDE.md data integrity protocol); this check never edits content/.`;
  }
  const manual = countOf(results, "REDIRECTED") + countOf(results, "BLOCKED");
  const pass = "PASS: no BROKEN or STUB URLs.";
  return manual === 0 ? pass : `${pass} Check the ${plural(manual, "REDIRECTED or BLOCKED URL")} by hand.`;
}

/** The report, one line per entry. Results are expected sorted by URL, as checkSources returns them. */
export function formatSourceReport(results: readonly SourceCheckResult[]): readonly string[] {
  const files = new Set(results.flatMap((result) => result.citedIn)).size;
  const header = `Source check: ${plural(results.length, "unique URL")} cited in ${plural(files, "content file")}.`;
  const sections = [[header], statusTable(results), hostTable(results), notOkList(results), [verdict(results)]];
  return sections.filter((section) => section.length > 0).flatMap((section, index) => (index === 0 ? section : ["", ...section]));
}

/** 1 when any URL is BROKEN or STUB, or nothing was checked; REDIRECTED and BLOCKED never fail the run. */
export function sourceCheckExitCode(results: readonly SourceCheckResult[]): number {
  return results.length === 0 || results.some((result) => isFailing(result.status)) ? 1 : 0;
}
