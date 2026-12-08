import fs from "node:fs";
import path from "node:path";
import { checkPiiInText } from "./checks/pii";
import type { ContentIssue, RawContentFile } from "./types";

export interface ReadResult {
  readonly files: readonly RawContentFile[];
  readonly errors: readonly ContentIssue[];
  readonly warnings: readonly ContentIssue[];
}

type EntryKind = "json" | "markdown" | "symlink" | "other";

interface Entry {
  readonly relPath: string;
  readonly kind: EntryKind;
}

interface FileRead {
  readonly file: RawContentFile | null;
  readonly errors: readonly ContentIssue[];
}

const BYTE_ORDER_MARK = "﻿";

const IGNORED_REASON: Readonly<Partial<Record<EntryKind, string>>> = {
  symlink: "ignored: symbolic links are not followed",
  other: "ignored: only .json content files (and .md notes) are read",
};

function isDirectory(dir: string): boolean {
  try {
    return fs.statSync(dir).isDirectory();
  } catch {
    return false;
  }
}

/** Walks the tree depth first, in name order. Symlinks are listed, never followed. */
function walk(root: string, relDir: string): Entry[] {
  const entries = fs
    .readdirSync(path.join(root, relDir), { withFileTypes: true })
    .sort((a, b) => a.name.localeCompare(b.name));
  return entries.flatMap((entry): Entry[] => {
    const relPath = relDir === "" ? entry.name : `${relDir}/${entry.name}`;
    if (entry.isSymbolicLink()) return [{ relPath, kind: "symlink" }];
    if (entry.isDirectory()) return walk(root, relPath);
    if (entry.isFile() && entry.name.endsWith(".json")) return [{ relPath, kind: "json" }];
    if (entry.isFile() && entry.name.endsWith(".md")) return [{ relPath, kind: "markdown" }];
    return [{ relPath, kind: "other" }];
  });
}

function errorCode(error: unknown): string {
  const code: unknown = error instanceof Error && "code" in error ? error.code : undefined;
  return typeof code === "string" ? code : "unknown error";
}

/** Line and column from a JSON.parse error, without the snippet of file text it may quote. */
function parsePosition(error: unknown): string {
  const match = error instanceof Error ? /line (\d+) column (\d+)/.exec(error.message) : null;
  return match === null ? "" : ` at line ${match[1]}, column ${match[2]}`;
}

function jsonIssue(relPath: string, message: string): ContentIssue {
  return { file: relPath, path: "", rule: "json", message };
}

function readText(fullPath: string): { readonly text: string } | { readonly error: unknown } {
  try {
    return { text: fs.readFileSync(fullPath, "utf8") };
  } catch (error) {
    return { error };
  }
}

function readJsonFile(root: string, relPath: string): FileRead {
  const read = readText(path.join(root, ...relPath.split("/")));
  if ("error" in read) {
    return { file: null, errors: [jsonIssue(relPath, `could not read file (${errorCode(read.error)})`)] };
  }
  const { text } = read;
  try {
    const data: unknown = JSON.parse(text.startsWith(BYTE_ORDER_MARK) ? text.slice(1) : text);
    return { file: { relPath, data }, errors: [] };
  } catch (error) {
    return {
      file: null,
      errors: [jsonIssue(relPath, `invalid JSON${parsePosition(error)}`), ...checkPiiInText(relPath, text)],
    };
  }
}

/** Reads every JSON file under the content root. Never throws: problems come back as issues. */
export function readContentFiles(root: string): ReadResult {
  if (!isDirectory(root)) {
    return {
      files: [],
      errors: [{ file: "", path: "", rule: "layout", message: `content directory not found: ${root}` }],
      warnings: [],
    };
  }
  const entries = walk(root, "");
  const reads = entries.filter((entry) => entry.kind === "json").map((entry) => readJsonFile(root, entry.relPath));
  const warnings = entries.flatMap((entry): ContentIssue[] => {
    const reason = IGNORED_REASON[entry.kind];
    return reason === undefined ? [] : [{ file: entry.relPath, path: "", rule: "layout", message: reason }];
  });
  return {
    files: reads.flatMap((read) => (read.file === null ? [] : [read.file])),
    errors: reads.flatMap((read) => read.errors),
    warnings,
  };
}
