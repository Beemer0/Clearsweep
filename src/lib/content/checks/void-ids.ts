import { findDuplicates } from "@/schemas/issues";
import type { Void } from "@/schemas/void";
import type { ContentIssue, ContentSet, ParsedFile } from "../types";
import { contentIssue } from "./issue";

/**
 * X5 (page anchors): every card links as `#<void-id>`, and a vehicle page mixes vehicle,
 * platform and baseline voids. So baseline void ids are unique across all baselines,
 * and no platform or profile void reuses one.
 */
export function checkVoidAnchors(content: ContentSet): ContentIssue[] {
  const baselineEntries = content.baselines.flatMap((file) =>
    file.data.voids.map((entry) => ({ id: entry.id, file: file.relPath })),
  );
  const duplicated = new Set(findDuplicates(baselineEntries.map((entry) => entry.id)));
  const baselineIssues = baselineEntries
    .filter((entry) => duplicated.has(entry.id))
    .map((entry) => contentIssue(entry.file, "X5", `void id "${entry.id}" is used by more than one baseline`, "voids"));
  const baselineIds = new Set(baselineEntries.map((entry) => entry.id));
  const reuses = (file: ParsedFile<{ readonly voids: readonly Void[] }>) =>
    file.data.voids
      .filter((entry) => baselineIds.has(entry.id))
      .map((entry) => contentIssue(file.relPath, "X5", `void id "${entry.id}" is already used by a baseline`, "voids"));
  // Report a shared baseline id once, at its later file.
  const laterBaselineIssues = baselineIssues.filter(
    (issue, index) => baselineIssues.findIndex((other) => other.message === issue.message) !== index,
  );
  return [...laterBaselineIssues, ...content.platforms.flatMap(reuses), ...content.vehicles.flatMap(reuses)];
}
