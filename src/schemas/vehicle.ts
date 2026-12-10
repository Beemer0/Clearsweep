import { z } from "zod";
import { BodyTypeSchema, PowertrainSchema } from "./enum-schemas";
import { isOemSourceType } from "./enums";
import { addRuleIssue, findDuplicates, type RefineCtx } from "./issues";
import { VERIFIED_LEVELS } from "./platform";
import {
  IsoDateSchema,
  MAX_MODEL_YEAR,
  ModelYearSchema,
  SchemaVersionSchema,
  ShortTextSchema,
  SlugSchema,
} from "./primitives";
import { SourceSchema } from "./source";
import { VoidSchema, checkUniqueVoidIds, checkVoidLevels } from "./void";

export const GenerationSchema = z.strictObject({
  label: ShortTextSchema,
  code: ShortTextSchema.optional(),
  yearStart: ModelYearSchema,
  yearEnd: ModelYearSchema.nullable(),
});
export type Generation = z.infer<typeof GenerationSchema>;

const VehicleObject = z.strictObject({
  schemaVersion: SchemaVersionSchema,
  id: z.string().min(1),
  make: SlugSchema,
  model: SlugSchema,
  generation: GenerationSchema,
  bodyType: BodyTypeSchema,
  powertrains: z.array(PowertrainSchema).min(1),
  platformId: SlugSchema.optional(),
  excludedPlatformVoids: z.array(SlugSchema).optional(),
  identitySources: z.array(SourceSchema).min(1),
  voids: z.array(VoidSchema),
  lastReviewed: IsoDateSchema,
});
type VehicleFields = z.infer<typeof VehicleObject>;

/** V10: unique powertrains, ordered generation years, OEM-only identity sources. */
function checkIdentity(profile: VehicleFields, ctx: RefineCtx): void {
  if (findDuplicates(profile.powertrains).length > 0) {
    addRuleIssue(ctx, "V10", "powertrains must be unique", ["powertrains"]);
  }
  const { yearStart, yearEnd } = profile.generation;
  if (yearEnd !== null && yearEnd < yearStart) {
    addRuleIssue(ctx, "V10", "generation.yearEnd must be null or ≥ yearStart", ["generation", "yearEnd"]);
  }
  profile.identitySources.forEach((source, index) => {
    if (!isOemSourceType(source.type)) {
      addRuleIssue(ctx, "V10", "identity sources must be OEM documents (oem_*)", ["identitySources", index, "type"]);
    }
  });
}

/** V10: each void's appliesTo stays inside the profile's powertrains and generation years. */
function checkVoidScope(profile: VehicleFields, ctx: RefineCtx): void {
  const { yearStart, yearEnd } = profile.generation;
  const lastYear = yearEnd ?? MAX_MODEL_YEAR;
  profile.voids.forEach((entry, index) => {
    const outside = (entry.appliesTo?.powertrains ?? []).filter((p) => !profile.powertrains.includes(p));
    if (outside.length > 0) {
      addRuleIssue(ctx, "V10", `appliesTo.powertrains not offered by this profile: ${outside.join(", ")}`, [
        "voids",
        index,
        "appliesTo",
        "powertrains",
      ]);
    }
    const years = entry.appliesTo?.years;
    if (years !== undefined && (years.start < yearStart || years.end > lastYear)) {
      addRuleIssue(ctx, "V10", "appliesTo.years must fall inside the generation's model years", [
        "voids",
        index,
        "appliesTo",
        "years",
      ]);
    }
  });
}

/** V10: excluded platform voids need a platform and must be unique. */
function checkExclusions(profile: VehicleFields, ctx: RefineCtx): void {
  const excluded = profile.excludedPlatformVoids ?? [];
  if (excluded.length > 0 && profile.platformId === undefined) {
    addRuleIssue(ctx, "V10", "excludedPlatformVoids needs a platformId", ["excludedPlatformVoids"]);
  }
  if (findDuplicates(excluded).length > 0) {
    addRuleIssue(ctx, "V10", "excludedPlatformVoids must be unique", ["excludedPlatformVoids"]);
  }
}

export const VehicleProfileSchema = VehicleObject.superRefine((profile, ctx) => {
  checkUniqueVoidIds(profile.voids, ctx);
  checkVoidLevels(profile.voids, VERIFIED_LEVELS, "V9", ctx);
  checkIdentity(profile, ctx);
  checkVoidScope(profile, ctx);
  checkExclusions(profile, ctx);
});
export type VehicleProfile = z.infer<typeof VehicleProfileSchema>;
