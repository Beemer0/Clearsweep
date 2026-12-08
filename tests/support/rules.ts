import type { z } from "zod";
import { ruleOfIssue, type RuleCode } from "@/schemas/issues";

/** Rule codes of every issue in a safeParse result (empty when parsing succeeded). */
export function rulesOf(result: z.ZodSafeParseResult<unknown>): RuleCode[] {
  return result.success ? [] : result.error.issues.map(ruleOfIssue);
}
