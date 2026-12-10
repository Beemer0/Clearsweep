import { z } from "zod";
import { BaselineIdSchema, BodyTypeSchema } from "./enum-schemas";
import { OVERLAY_BASELINE_ID, ZONE_IDS, type ZoneId } from "./enums";
import { addRuleIssue, type RefineCtx } from "./issues";
import { BodyTextSchema, IsoDateSchema, SchemaVersionSchema, ShortTextSchema } from "./primitives";
import { VoidSchema, checkUniqueVoidIds, checkVoidLevels } from "./void";

export const ZoneInfoSchema = z.strictObject({
  label: ShortTextSchema,
  overview: BodyTextSchema,
});
export type ZoneInfo = z.infer<typeof ZoneInfoSchema>;

const zoneShape = Object.fromEntries(ZONE_IDS.map((zone) => [zone, ZoneInfoSchema])) as Record<
  ZoneId,
  typeof ZoneInfoSchema
>;

/** All six zones are required keys. */
export const ZonesSchema = z.strictObject(zoneShape);

const BaselineObject = z.strictObject({
  schemaVersion: SchemaVersionSchema,
  id: BaselineIdSchema,
  name: ShortTextSchema,
  description: BodyTextSchema,
  silhouette: BodyTypeSchema,
  overlay: z.literal("high_voltage").optional(),
  zones: ZonesSchema,
  voids: z.array(VoidSchema),
  lastReviewed: IsoDateSchema,
});
type BaselineFields = z.infer<typeof BaselineObject>;

/**
 * V8: every zone of a body baseline has at least one void. The ev_hybrid overlay only
 * covers zones with typical high-voltage parts, so it needs at least one void overall;
 * its zone overviews say where there is nothing high-voltage to add.
 */
function checkZoneCoverage(baseline: BaselineFields, ctx: RefineCtx): void {
  if (baseline.id === OVERLAY_BASELINE_ID) {
    if (baseline.voids.length === 0) addRuleIssue(ctx, "V8", "the overlay needs at least one void", ["voids"]);
    return;
  }
  const covered = new Set(baseline.voids.map((entry) => entry.zone));
  for (const zone of ZONE_IDS) {
    if (!covered.has(zone)) addRuleIssue(ctx, "V8", `zone ${zone} has no voids`, ["voids"]);
  }
}

/** V8: overlay only and always on ev_hybrid; body baselines use their own silhouette. */
function checkOverlayAndSilhouette(baseline: BaselineFields, ctx: RefineCtx): void {
  const isOverlay = baseline.id === OVERLAY_BASELINE_ID;
  if (isOverlay && baseline.overlay === undefined) {
    addRuleIssue(ctx, "V8", `${OVERLAY_BASELINE_ID} needs "overlay": "high_voltage"`, ["overlay"]);
  }
  if (!isOverlay && baseline.overlay !== undefined) {
    addRuleIssue(ctx, "V8", `only ${OVERLAY_BASELINE_ID} may have an overlay`, ["overlay"]);
  }
  if (!isOverlay && baseline.silhouette !== baseline.id) {
    addRuleIssue(ctx, "V8", `silhouette must be "${baseline.id}"`, ["silhouette"]);
  }
}

export const BaselineSchema = BaselineObject.superRefine((baseline, ctx) => {
  checkUniqueVoidIds(baseline.voids, ctx);
  checkVoidLevels(baseline.voids, ["general_anatomy"], "V8", ctx);
  checkZoneCoverage(baseline, ctx);
  checkOverlayAndSilhouette(baseline, ctx);
});
export type Baseline = z.infer<typeof BaselineSchema>;
