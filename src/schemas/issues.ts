import type { z } from "zod";

/**
 * Rule codes from docs/SCHEMA.md §10, plus:
 * - `schema`: a basic shape/type failure (wrong type, length, enum value)
 * - `json`: the file is not valid JSON
 * - `layout`: the file is somewhere the content layout does not allow
 */
export const RULE_CODES = [
  "V1", "V2", "V3", "V4", "V5", "V6", "V7", "V8", "V9", "V10", "V11", "V12", "V13",
  "X1", "X2", "X3", "X4", "X5", "X6", "X7", "X8", "X9", "X10", "X11",
  "schema", "json", "layout",
] as const;
export type RuleCode = (typeof RULE_CODES)[number];

const RULE_CODE_SET: ReadonlySet<string> = new Set(RULE_CODES);

export function isRuleCode(value: unknown): value is RuleCode {
  return typeof value === "string" && RULE_CODE_SET.has(value);
}

export type RefineCtx = z.RefinementCtx<unknown>;

/** Adds a custom issue tagged with its rule code. `path` is relative to the refined value. */
export function addRuleIssue(ctx: RefineCtx, rule: RuleCode, message: string, path: PropertyKey[] = []): void {
  ctx.addIssue({ code: "custom", message, path, params: { rule } });
}

/** Maps a Zod issue to the rule it breaks. */
export function ruleOfIssue(issue: z.core.$ZodIssue): RuleCode {
  const tagged: unknown = issue.code === "custom" ? issue.params?.rule : undefined;
  if (isRuleCode(tagged)) return tagged;
  if (issue.code === "unrecognized_keys") return "V1";
  if (issue.path[0] === "schemaVersion") return "V2";
  return "schema";
}

/** ["voids", 0, "safetyHazards"] → "voids[0].safetyHazards" */
export function formatIssuePath(path: readonly PropertyKey[]): string {
  return path.reduce<string>((acc, segment) => {
    if (typeof segment === "number") return `${acc}[${segment}]`;
    const key = String(segment);
    return acc === "" ? key : `${acc}.${key}`;
  }, "");
}

export function findDuplicates<T>(values: readonly T[]): T[] {
  const seen = new Set<T>();
  const duplicates = new Set<T>();
  for (const value of values) {
    if (seen.has(value)) duplicates.add(value);
    seen.add(value);
  }
  return [...duplicates];
}
