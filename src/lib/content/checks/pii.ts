import { formatIssuePath } from "@/schemas/issues";
import type { ContentIssue, RawContentFile } from "../types";
import { contentIssue } from "./issue";

export interface PiiFinding {
  readonly path: string;
  readonly kind: string;
}

/** Patterns for data that must never be committed (docs/SCHEMA.md §10, X9). */
const PII_PATTERNS: ReadonlyArray<{ readonly kind: string; readonly pattern: RegExp }> = [
  {
    // 17 VIN characters (no I, O, Q), at least one digit, not part of a longer alphanumeric run.
    kind: "VIN-like token",
    pattern: /(?<![A-Z0-9])(?=[A-HJ-NPR-Z0-9]*\d)[A-HJ-NPR-Z0-9]{17}(?![A-Z0-9])/i,
  },
  { kind: "email address", pattern: /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i },
  {
    // North American numbers: separated forms, "(555) 123-4567", or 10 bare digits.
    kind: "phone number",
    pattern: /(?<!\d)(?:(?:\+?1[\s.-]?)?(?:\(\d{3}\)\s?|\d{3}[\s.-])\d{3}[\s.-]\d{4}|\d{10})(?!\d)/,
  },
];

/** A document ID in an OEM address. Its last group can hold ten digits in a row, which is no phone number. */
const GUID_PATTERN = /(?<![A-F0-9])[A-F0-9]{8}(?:-[A-F0-9]{4}){3}-[A-F0-9]{12}(?![A-F0-9])/gi;

const REDACTED_KEY = "<redacted key>";

function matchText(text: string, path: readonly PropertyKey[]): PiiFinding[] {
  const withoutGuids = text.replace(GUID_PATTERN, " ");
  return PII_PATTERNS.filter(({ pattern }) => pattern.test(withoutGuids)).map(({ kind }) => ({
    path: formatIssuePath(path),
    kind,
  }));
}

/** Object keys that look like PII are replaced in reported paths, so reports never echo them. */
function safeKey(key: string): string {
  return matchText(key, []).length > 0 ? REDACTED_KEY : key;
}

/**
 * Finds PII-like data anywhere in a JSON value: strings, numbers and object keys.
 * Findings name the kind and location, never the matched text.
 */
export function findPii(value: unknown, path: readonly PropertyKey[] = []): PiiFinding[] {
  if (typeof value === "string") return matchText(value, path);
  if (typeof value === "number") return matchText(String(value), path);
  if (Array.isArray(value)) return value.flatMap((item, index) => findPii(item, [...path, index]));
  if (value !== null && typeof value === "object") {
    return Object.entries(value).flatMap(([key, item]) => {
      const keyPath = [...path, safeKey(key)];
      return [...matchText(key, keyPath), ...findPii(item, keyPath)];
    });
  }
  return [];
}

export function piiIssue(file: string, finding: PiiFinding): ContentIssue {
  return contentIssue(file, "X9", `possible ${finding.kind}: remove personal data`, finding.path);
}

/** X9 for text that is not valid JSON, so PII is caught even when parsing fails. */
export function checkPiiInText(file: string, text: string): ContentIssue[] {
  return matchText(text, []).map((finding) => piiIssue(file, finding));
}

/** X9: scans raw files, so PII is caught even in files that fail their schema. */
export function checkPii(files: readonly RawContentFile[]): ContentIssue[] {
  return files.flatMap((file) => findPii(file.data).map((finding) => piiIssue(file.relPath, finding)));
}
