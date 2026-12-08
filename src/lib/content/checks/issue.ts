import type { RuleCode } from "@/schemas/issues";
import type { ContentIssue } from "../types";

export function contentIssue(file: string, rule: RuleCode, message: string, path = ""): ContentIssue {
  return { file, path, rule, message };
}

/** Groups items by key, keeping their original order within each group. */
export function groupBy<T>(items: readonly T[], keyOf: (item: T) => string): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const key = keyOf(item);
    const group = groups.get(key);
    if (group === undefined) groups.set(key, [item]);
    else group.push(item);
  }
  return groups;
}
