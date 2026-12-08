import { readContentFiles } from "./read";
import { formatValidationReport } from "./report";
import { summarizeContent } from "./summary";
import { validateContent } from "./validate";

/** Validates the content tree at `root`, writes the report, and returns the process exit code. */
export function runContentValidation(root: string, write: (line: string) => void): number {
  const { files, errors, warnings } = readContentFiles(root);
  const result = validateContent(files, errors, warnings);
  const summary = result.content === null ? null : summarizeContent(result.content);
  formatValidationReport(result, summary).forEach((line) => write(line));
  return result.errors.length > 0 ? 1 : 0;
}
