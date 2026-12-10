/**
 * Dev-only: checks that every quote in a quotes file appears on its cited PDF page (pdftotext
 * output) or in its HTML manual's text. Exits 1 when a quote is missing or cannot be checked.
 * See docs/CONTENT-WORKFLOW.md and src/lib/research/quotes.ts.
 *
 *   npm run check:quotes -- <quotes.json> [--all] [--list <regex>]
 *   npm run check:quotes -- --page <file.txt> <pdfPage>
 */
import fs from "node:fs";
import path from "node:path";
import {
  checkQuotes,
  createTextReader,
  formatQuoteCheck,
  pageMarks,
  parseQuotesFile,
  splitPages,
  summarizeQuoteChecks,
  type QuoteCheck,
} from "../src/lib/research/quotes";

const USAGE = [
  "usage: npm run check:quotes -- <quotes.json> [--all] [--list <regex>]",
  "       npm run check:quotes -- --page <file.txt> <pdfPage>",
].join("\n");

interface Output {
  readonly lines: readonly string[];
  readonly failed: boolean;
}

/** Prints one PDF page of extracted text, to read its printed page number and copy quotes verbatim. */
function showPage(file: string | undefined, pageArg: string | undefined): Output {
  const pageNumber = Number(pageArg);
  if (file === undefined || !Number.isInteger(pageNumber) || pageNumber < 1) throw new Error(USAGE);
  const pages = splitPages(fs.readFileSync(file, "utf8"));
  const page = pages[pageNumber - 1];
  if (page === undefined) throw new Error(`${file} has ${pages.length} pages`);
  const marks = pageMarks(page);
  return {
    lines: [`PDF page ${pageNumber} of ${pages.length} (first line "${marks.first}", last line "${marks.last}")`, page],
    failed: false,
  };
}

function listMatching(checks: readonly QuoteCheck[], pattern: string): string[] {
  const filter = new RegExp(pattern, "i");
  return checks
    .filter(({ entry }) => filter.test([entry.doc, entry.section, entry.quote, ...entry.flags].join(" ")))
    .map(({ entry }) => {
      const flags = entry.flags.length === 0 ? "" : ` {${entry.flags.join("; ")}}`;
      return `- [${entry.doc}] ${entry.section} | p.${entry.printedPage ?? "?"} PDF ${entry.pdfPage ?? "-"} | ${entry.quote}${flags}`;
    });
}

/** `--all` and `--list <regex>`, in any order; anything else is a usage error. */
function parseOptions(options: readonly string[]): { readonly all: boolean; readonly pattern: string | undefined } {
  let all = false;
  let pattern: string | undefined;
  for (let index = 0; index < options.length; index += 1) {
    const option = options[index];
    const next = options[index + 1];
    if (option === "--all") {
      all = true;
    } else if (option === "--list" && next !== undefined && !next.startsWith("--")) {
      pattern = next;
      index += 1;
    } else {
      throw new Error(USAGE);
    }
  }
  return { all, pattern };
}

function runChecks(args: readonly string[]): Output {
  const [file, ...options] = args;
  if (file === undefined || file.startsWith("-")) throw new Error(USAGE);
  const { all, pattern } = parseOptions(options);
  const checks = checkQuotes(parseQuotesFile(fs.readFileSync(file, "utf8")), createTextReader(path.dirname(path.resolve(file))));
  const shown = all
    ? checks
    : checks.filter((check) => (check.status !== "exact" && check.status !== "unchecked") || check.warnings.length > 0);
  const summary = summarizeQuoteChecks(checks);
  return {
    lines: [...shown.map(formatQuoteCheck), ...(pattern === undefined ? [] : listMatching(checks, pattern)), summary.line],
    failed: summary.failed,
  };
}

try {
  const args = process.argv.slice(2);
  const output = args[0] === "--page" ? showPage(args[1], args[2]) : runChecks(args);
  process.stdout.write(`${output.lines.join("\n")}\n`);
  if (output.failed) process.exitCode = 1;
} catch (error) {
  process.stderr.write(`check-quotes: ${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
}
