import type { ContentSummary } from "./summary";
import type { ContentIssue, ValidationResult } from "./types";

function formatIssue(level: "ERROR" | "WARN", issue: ContentIssue): string {
  const file = issue.file === "" ? "(content root)" : `content/${issue.file}`;
  const where = issue.path === "" ? file : `${file} › ${issue.path}`;
  return `${level} [${issue.rule}] ${where}: ${issue.message}`;
}

function formatSummary(summary: ContentSummary): string {
  const { oem_documented, community_verified, general_anatomy } = summary.voidsByLevel;
  return (
    `Content: ${summary.baselines} baselines, ${summary.platforms} platform(s), ${summary.vehicles} vehicle profile(s), ` +
    `${summary.models} registry model(s) — voids: ${oem_documented} oem_documented, ` +
    `${community_verified} community_verified, ${general_anatomy} general_anatomy`
  );
}

/** Human-readable validation report, one line per entry. */
export function formatValidationReport(result: ValidationResult, summary: ContentSummary | null = null): string[] {
  return [
    ...result.errors.map((issue) => formatIssue("ERROR", issue)),
    ...result.warnings.map((issue) => formatIssue("WARN", issue)),
    ...(result.crossChecked ? [] : ["Cross-file checks were skipped: fix the errors above first."]),
    ...(summary === null ? [] : [formatSummary(summary)]),
    `${result.errors.length} error(s), ${result.warnings.length} warning(s)`,
  ];
}
