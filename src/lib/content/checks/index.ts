import type { ContentSet, CrossCheckResult } from "../types";
import { checkRegistryAndAliases } from "./aliases";
import { checkBaselines } from "./baselines";
import { checkFileIds } from "./file-ids";
import { checkGenerationOverlap } from "./generations";
import { checkSpots } from "./spots";
import { checkPlatformReferences, checkRegistryReferences } from "./references";
import { checkVoidAnchors } from "./void-ids";

/** Runs the cross-file rules X1–X8, X10 and X11 (X9 runs on raw files, see ./pii). */
export function crossValidate(content: ContentSet): CrossCheckResult {
  const results: readonly CrossCheckResult[] = [
    { errors: checkFileIds(content), warnings: [] },
    { errors: checkBaselines(content), warnings: [] },
    checkRegistryReferences(content),
    checkPlatformReferences(content),
    { errors: checkGenerationOverlap(content), warnings: [] },
    { errors: checkRegistryAndAliases(content), warnings: [] },
    { errors: checkVoidAnchors(content), warnings: [] },
    { errors: checkSpots(content), warnings: [] },
  ];
  return {
    errors: results.flatMap((result) => result.errors),
    warnings: results.flatMap((result) => result.warnings),
  };
}
