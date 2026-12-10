import { z } from "zod";
import { BodyTypeSchema } from "./enum-schemas";
import { addRuleIssue, findDuplicates } from "./issues";
import { BodyTextSchema, IsoDateSchema, SchemaVersionSchema, ShortTextSchema, SlugSchema } from "./primitives";
import { VoidSchema, checkUniqueVoidIds, checkVoidLevels } from "./void";

/** Verification levels allowed outside baselines (V9). */
export const VERIFIED_LEVELS = ["oem_documented", "community_verified"] as const;

const PlatformObject = z.strictObject({
  schemaVersion: SchemaVersionSchema,
  id: SlugSchema,
  name: ShortTextSchema,
  description: BodyTextSchema,
  bodyTypes: z.array(BodyTypeSchema).min(1),
  voids: z.array(VoidSchema).min(1),
  lastReviewed: IsoDateSchema,
});

export const PlatformSchema = PlatformObject.superRefine((platform, ctx) => {
  checkUniqueVoidIds(platform.voids, ctx);
  checkVoidLevels(platform.voids, VERIFIED_LEVELS, "V9", ctx);
  if (findDuplicates(platform.bodyTypes).length > 0) {
    addRuleIssue(ctx, "V7", "bodyTypes must be unique", ["bodyTypes"]);
  }
});
export type Platform = z.infer<typeof PlatformSchema>;
