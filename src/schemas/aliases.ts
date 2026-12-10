import { z } from "zod";
import { BaselineIdSchema } from "./enum-schemas";
import { addRuleIssue } from "./issues";
import { SchemaVersionSchema, ShortTextSchema, SlugSchema } from "./primitives";

/**
 * One search alias (slang, abbreviation or common spelling) and what it points to:
 * a make, a make + model, or a body-type baseline.
 */
export const AliasEntrySchema = z
  .strictObject({
    alias: ShortTextSchema,
    make: SlugSchema.optional(),
    model: SlugSchema.optional(),
    baseline: BaselineIdSchema.optional(),
  })
  .superRefine((entry, ctx) => {
    const pointsToVehicle = entry.make !== undefined;
    const pointsToBaseline = entry.baseline !== undefined;
    if (pointsToVehicle === pointsToBaseline) {
      addRuleIssue(ctx, "V11", "an alias needs exactly one target: make (optionally with model) or baseline");
    }
    if (entry.model !== undefined && entry.make === undefined) {
      addRuleIssue(ctx, "V11", "model targets also need their make", ["model"]);
    }
  });
export type AliasEntry = z.infer<typeof AliasEntrySchema>;

/** content/aliases.json: the single source of search aliases. */
export const AliasTableSchema = z.strictObject({
  schemaVersion: SchemaVersionSchema,
  aliases: z.array(AliasEntrySchema).min(1),
});
export type AliasTable = z.infer<typeof AliasTableSchema>;
