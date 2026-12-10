/**
 * Dev-only citation checks (docs/CONTENT-WORKFLOW.md), used by scripts/check-quotes.ts and never
 * by the app. A quotes file lists verbatim quotes from downloaded OEM documents; each quote is
 * matched against the text of its cited PDF page (pdftotext output, pages split on form feeds),
 * or against the whole text of an HTML manual.
 */
import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import { formatIssuePath } from "@/schemas/issues";
import { isHttpsUrl } from "@/schemas/source";

/** Research rule: quote only the sentences that state the fact. */
export const QUOTE_MAX_WORDS = 40;
const FORM_FEED = "\f";
const MARK_MAX_CHARS = 60;
const QUOTE_PREVIEW_CHARS = 80;

export const QuoteEntrySchema = z.strictObject({
  doc: z.string().trim().min(1),
  url: z.string().refine(isHttpsUrl, "must be an https:// URL"),
  /** Extracted text of the document: absolute, or relative to the quotes file. null = not checkable by script. */
  localText: z.string().trim().min(1).nullable(),
  /** 1-based page in the PDF file (not the printed page); null for unpaginated HTML. */
  pdfPage: z.int().min(1).nullable(),
  printedPage: z.string().nullable(),
  section: z.string().trim().min(1),
  quote: z.string().trim().min(1),
  flags: z.array(z.string()).default([]),
});
export type QuoteEntry = z.infer<typeof QuoteEntrySchema>;

/** Parses and validates a quotes file. Throws with every problem and where it is. */
export function parseQuotesFile(text: string): QuoteEntry[] {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch (error) {
    throw new Error(`quotes file is not valid JSON: ${error instanceof Error ? error.message : String(error)}`);
  }
  const result = z.array(QuoteEntrySchema).safeParse(data);
  if (result.success) return result.data;
  const problems = result.error.issues.map((issue) => `${formatIssuePath(issue.path) || "(file)"}: ${issue.message}`);
  throw new Error(`quotes file is invalid:\n${problems.join("\n")}`);
}

/** pdftotext separates pages with form feeds and ends the last page with one too. */
export function splitPages(text: string): string[] {
  const pages = text.split(FORM_FEED);
  return text.endsWith(FORM_FEED) ? pages.slice(0, -1) : pages;
}

/**
 * Evens out what PDF text extraction and typing change: ligatures and other compatibility
 * characters, curly quotes, soft hyphens, a hyphen at a line break, dash variants (en, em and a
 * typed "--" all become "-"), line wrapping and layout indentation, case.
 */
export function normalizeForMatch(text: string): string {
  return text
    .normalize("NFKC")
    .replace(/[‘’‚‛]/g, "'")
    .replace(/[“”„‟]/g, '"')
    .replace(/­/g, "")
    .replace(/‐/g, "-")
    .replace(/-\s*\n\s*/g, "-") // only hyphens join across a line; dashes are mapped after this
    .replace(/[‒-―]|--/g, "-")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

/** Without spaces and hyphens: survives a word hyphenated across a line ("cuphol-der"), and nothing else. */
function looseForMatch(normalized: string): string {
  return normalized.replace(/[\s-]/g, "");
}

/** Numbers with their inner punctuation ("2.5", "1,000", "10-20"), which a loose match must not blur. */
function numbersIn(normalized: string): string[] {
  return normalized.match(/\d+(?:[.,:/-]\d+)*/g) ?? [];
}

const hasLetterOrDigit = (text: string) => /[\p{L}\p{N}]/u.test(text);

export type MatchKind = "exact" | "loose";

/**
 * Where `quote` appears in `text`: "exact" after normalizing; "loose" when it matches only once
 * spaces and hyphens are ignored and every number in the quote is on the page as written; or null.
 */
export function findQuote(text: string, quote: string): MatchKind | null {
  const normalizedQuote = normalizeForMatch(quote);
  if (!hasLetterOrDigit(normalizedQuote)) return null;
  const normalizedText = normalizeForMatch(text);
  if (normalizedText.includes(normalizedQuote)) return "exact";
  if (!looseForMatch(normalizedText).includes(looseForMatch(normalizedQuote))) return null;
  return numbersIn(normalizedQuote).every((number) => normalizedText.includes(number)) ? "loose" : null;
}

const NAMED_ENTITIES: Readonly<Record<string, string>> = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ",
  lsquo: "‘", rsquo: "’", ldquo: "“", rdquo: "”",
  ndash: "–", mdash: "—", hellip: "…", deg: "°", reg: "®", trade: "™", copy: "©",
};
const MAX_CODE_POINT = 0x10ffff;

function decodeEntity(match: string, body: string): string {
  if (!body.startsWith("#")) return NAMED_ENTITIES[body.toLowerCase()] ?? match;
  const isHex = body[1] === "x" || body[1] === "X";
  const codePoint = Number.parseInt(body.slice(isHex ? 2 : 1), isHex ? 16 : 10);
  return codePoint <= MAX_CODE_POINT ? String.fromCodePoint(codePoint) : match;
}

/**
 * Visible text of an HTML page, for matching quotes only: the output is never rendered,
 * so this is text extraction, not sanitizing.
 */
export function htmlToText(html: string): string {
  return html
    .replace(/<(script|style)\b[\s\S]*?<\/\1\s*>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<[^>]*>/g, " ")
    .replace(/&(#x[0-9a-f]+|#[0-9]+|[a-z]+);/gi, decodeEntity);
}

/** First and last non-blank lines of a page: where running heads and printed page numbers sit. */
export function pageMarks(page: string): { readonly first: string; readonly last: string } {
  const lines = page
    .split("\n")
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter((line) => line !== "");
  return { first: lines[0] ?? "", last: lines.at(-1) ?? "" };
}

export type QuoteStatus = MatchKind | "missing" | "unchecked" | "error";

export interface QuoteCheck {
  /** 1-based position in the quotes file. */
  readonly index: number;
  readonly entry: QuoteEntry;
  readonly status: QuoteStatus;
  readonly detail: string;
  readonly warnings: readonly string[];
}

/** Reads a document's extracted text by its `localText` value. Throws when it cannot. */
export type TextReader = (localText: string) => string;

/** Reads text files, resolving relative paths against `baseDir` (the quotes file's folder). */
export function createTextReader(baseDir: string): TextReader {
  return (localText) => fs.readFileSync(path.resolve(baseDir, localText), "utf8");
}

const isHtmlPath = (file: string) => /\.html?$/i.test(file);

function clip(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

function wordWarnings(quote: string): string[] {
  const words = quote.split(/\s+/).filter((word) => word !== "").length;
  return words > QUOTE_MAX_WORDS ? [`quote is ${words} words; keep quotes under ${QUOTE_MAX_WORDS}`] : [];
}

type Verdict = Pick<QuoteCheck, "status" | "detail">;

/** Matches one quote against its page (or the whole text when it has no PDF page). */
function judge(entry: QuoteEntry, text: string, localText: string): Verdict {
  if (entry.pdfPage === null) {
    const whole = isHtmlPath(localText) ? htmlToText(text) : text;
    return { status: findQuote(whole, entry.quote) ?? "missing", detail: "" };
  }
  const pages = splitPages(text);
  const page = pages[entry.pdfPage - 1];
  if (page === undefined) {
    return { status: "error", detail: `${localText} has ${pages.length} pages, so PDF page ${entry.pdfPage} does not exist` };
  }
  const found = findQuote(page, entry.quote);
  if (found !== null) return { status: found, detail: "" };
  const marks = pageMarks(page);
  const detail = `page starts "${clip(marks.first, MARK_MAX_CHARS)}" and ends "${clip(marks.last, MARK_MAX_CHARS)}"`;
  return { status: "missing", detail };
}

/** Checks every quote, reading each text file once. */
export function checkQuotes(entries: readonly QuoteEntry[], read: TextReader): QuoteCheck[] {
  const texts = new Map<string, string | Error>();
  const load = (localText: string): string | Error => {
    const cached = texts.get(localText);
    if (cached !== undefined) return cached;
    let loaded: string | Error;
    try {
      loaded = read(localText);
    } catch (error) {
      loaded = error instanceof Error ? error : new Error(String(error));
    }
    texts.set(localText, loaded);
    return loaded;
  };
  return entries.map((entry, position) => {
    const base = { index: position + 1, entry, warnings: wordWarnings(entry.quote) };
    if (entry.localText === null) return { ...base, status: "unchecked", detail: "no local text to check against" };
    const text = load(entry.localText);
    if (text instanceof Error) return { ...base, status: "error", detail: text.message };
    return { ...base, ...judge(entry, text, entry.localText) };
  });
}

const STATUS_LABELS: Readonly<Record<QuoteStatus, string>> = {
  exact: "OK",
  loose: "LOOSE",
  missing: "MISS",
  unchecked: "SKIP",
  error: "ERROR",
};
const LABEL_WIDTH = 6;

/** One line per quote, plus indented lines for details and warnings. */
export function formatQuoteCheck(check: QuoteCheck): string {
  const { entry } = check;
  const where = entry.pdfPage === null ? "whole text" : `PDF p.${entry.pdfPage}`;
  const printed = entry.printedPage === null ? "" : ` (printed ${entry.printedPage})`;
  const head = `${STATUS_LABELS[check.status].padEnd(LABEL_WIDTH)}#${check.index} [${entry.doc}] ${where}${printed}`;
  const notes = [check.status === "exact" ? "" : check.detail, ...check.warnings].filter((note) => note !== "");
  const indent = " ".repeat(LABEL_WIDTH);
  return [`${head}: ${JSON.stringify(clip(entry.quote, QUOTE_PREVIEW_CHARS))}`, ...notes.map((note) => indent + note)].join("\n");
}

export interface QuoteSummary {
  readonly counts: Readonly<Record<QuoteStatus, number>>;
  readonly line: string;
  /** True when any quote was not found or could not be checked because of an error. */
  readonly failed: boolean;
}

export function summarizeQuoteChecks(checks: readonly QuoteCheck[]): QuoteSummary {
  const counts: Record<QuoteStatus, number> = { exact: 0, loose: 0, missing: 0, unchecked: 0, error: 0 };
  for (const check of checks) counts[check.status] += 1;
  const line =
    `${checks.length} quote(s): ${counts.exact} exact, ${counts.loose} loose, ${counts.missing} missing, ` +
    `${counts.unchecked} unchecked (no local text), ${counts.error} error(s)`;
  return { counts, line, failed: counts.missing + counts.error > 0 };
}
