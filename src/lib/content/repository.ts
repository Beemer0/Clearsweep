import "server-only";
import path from "node:path";
import { deepFreeze } from "@/lib/freeze";
import { readContentFiles } from "./read";
import { formatValidationReport } from "./report";
import type { ContentSet } from "./types";
import { validateContent } from "./validate";

/** Build-time only: Next.js runs from the project root. */
export const CONTENT_ROOT = path.join(process.cwd(), "content");

export class ContentValidationError extends Error {
  readonly report: readonly string[];

  constructor(report: readonly string[]) {
    super(`Content validation failed:\n${report.join("\n")}`);
    this.name = "ContentValidationError";
    this.report = report;
  }
}

const cache = new Map<string, ContentSet>();

/**
 * Loads and validates the content tree once per root and returns it deeply frozen.
 * Throws ContentValidationError so `next build` fails on invalid content.
 */
export function getContent(root: string = CONTENT_ROOT): ContentSet {
  const cached = cache.get(root);
  if (cached !== undefined) return cached;
  const { files, errors, warnings } = readContentFiles(root);
  const result = validateContent(files, errors, warnings);
  if (result.content === null) throw new ContentValidationError(formatValidationReport(result));
  const content = deepFreeze(result.content);
  cache.set(root, content);
  return content;
}
