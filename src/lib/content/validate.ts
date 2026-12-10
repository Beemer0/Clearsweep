import { crossValidate } from "./checks";
import { MAX_JSON_DEPTH, exceedsDepth } from "./checks/depth";
import { contentIssue } from "./checks/issue";
import { checkPii } from "./checks/pii";
import { parseContentFiles } from "./parse";
import type { ContentIssue, RawContentFile, ValidationResult } from "./types";

/**
 * Validates a content tree: nesting depth, per-file schemas (V1–V12) and the PII guard (X9)
 * first, then the cross-file rules once every file is individually valid.
 * `readErrors` / `readWarnings` carry what was found while reading files from disk.
 */
export function validateContent(
  files: readonly RawContentFile[],
  readErrors: readonly ContentIssue[] = [],
  readWarnings: readonly ContentIssue[] = [],
): ValidationResult {
  const tooDeep = new Set(files.filter((file) => exceedsDepth(file.data)));
  const checkable = files.filter((file) => !tooDeep.has(file));
  const depthErrors = [...tooDeep].map((file) =>
    contentIssue(file.relPath, "json", `nested more than ${MAX_JSON_DEPTH} levels deep`),
  );
  const parsed = parseContentFiles(checkable);
  const fileErrors = [...readErrors, ...depthErrors, ...parsed.errors, ...checkPii(checkable)];
  if (fileErrors.length > 0) {
    return { content: null, errors: fileErrors, warnings: readWarnings, crossChecked: false };
  }
  const cross = crossValidate(parsed.content);
  return {
    content: cross.errors.length === 0 ? parsed.content : null,
    errors: cross.errors,
    warnings: [...readWarnings, ...cross.warnings],
    crossChecked: true,
  };
}
