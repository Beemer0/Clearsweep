import { z } from "zod";
import {
  AccessLevelSchema,
  GenericToolSchema,
  PinAreaSchema,
  PinSideSchema,
  PowertrainSchema,
  SafetyHazardSchema,
  VerificationLevelSchema,
  VoidCategorySchema,
  ZoneIdSchema,
} from "./enum-schemas";
import { ALLOWED_SOURCE_TYPES, PIN_AREA_ZONES, hasPinSide, type VerificationLevel } from "./enums";
import { addRuleIssue, findDuplicates, type RefineCtx, type RuleCode } from "./issues";
import { PIN_LABEL_MAX } from "./limits";
import { BodyTextSchema, BriefSchema, IsoDateSchema, ModelYearSchema, ShortTextSchema, SlugSchema } from "./primitives";
import { SourceSchema, citedDocumentKey } from "./source";

export const MAX_INSPECTION_STEPS = 8;
export const MAX_INDICATORS = 8;
export const MAX_TOOLS = 6;
export const MAX_LOCATION_SEGMENTS = 5;
export const MAX_ADDITIONAL_SOURCES = 7;

const AppliesToSchema = z.strictObject({
  powertrains: z.array(PowertrainSchema).min(1).optional(),
  years: z.strictObject({ start: ModelYearSchema, end: ModelYearSchema }).optional(),
  trimNote: ShortTextSchema.optional(), // e.g. "If equipped" or the trims the source names
});

/**
 * Where the drawing shows the spot, and its short name. On platform and vehicle voids, as far as the
 * cited sources state it; on body-type guides, where it typically is.
 */
const PinSchema = z.strictObject({
  area: PinAreaSchema,
  otherArea: PinAreaSchema.optional(), // a second place the card covers: another version, or both rows of doors
  side: PinSideSchema,
  label: z.string().trim().min(1).max(PIN_LABEL_MAX), // "Under the rear seat"; the title says it in full
});

const VoidObject = z.strictObject({
  id: SlugSchema,
  title: ShortTextSchema,
  zone: ZoneIdSchema,
  category: VoidCategorySchema,
  locationPath: z.array(ShortTextSchema).min(1).max(MAX_LOCATION_SEGMENTS), // "Cargo area" › "Floor" › …
  pin: PinSchema,
  /** One line from this card's own text: how the spot opens, or where it is if it is look-only. */
  brief: BriefSchema,
  summary: BodyTextSchema,
  safetyHazards: z.array(SafetyHazardSchema),
  safetyNote: BodyTextSchema.optional(),
  accessLevel: AccessLevelSchema,
  inspectionSteps: z.array(BodyTextSchema).min(1).max(MAX_INSPECTION_STEPS),
  normalIndicators: z.array(ShortTextSchema).max(MAX_INDICATORS).optional(),
  anomalyIndicators: z.array(ShortTextSchema).max(MAX_INDICATORS).optional(),
  tools: z.array(GenericToolSchema).max(MAX_TOOLS).optional(),
  fastenerNotes: BodyTextSchema.optional(),
  appliesTo: AppliesToSchema.optional(),
  verificationLevel: VerificationLevelSchema,
  source: SourceSchema,
  /** Further citations, e.g. for a hazard the primary source does not cover. Same type rules (V4). */
  additionalSources: z.array(SourceSchema).max(MAX_ADDITIONAL_SOURCES).optional(),
  lastVerified: IsoDateSchema,
});
type VoidFields = z.infer<typeof VoidObject>;

/** V3: at least one hazard, no duplicates, `none_noted` only on its own. */
function checkHazards(entry: VoidFields, ctx: RefineCtx): void {
  const hazards = entry.safetyHazards;
  if (hazards.length === 0) {
    addRuleIssue(ctx, "V3", "declare at least one safety hazard (use none_noted if the source notes none)", [
      "safetyHazards",
    ]);
  }
  if (findDuplicates(hazards).length > 0) {
    addRuleIssue(ctx, "V3", "safety hazards must be unique", ["safetyHazards"]);
  }
  if (hazards.includes("none_noted") && hazards.length > 1) {
    addRuleIssue(ctx, "V3", "none_noted must be the only hazard when present", ["safetyHazards"]);
  }
}

/** V4: every source type (primary and additional) must be allowed for the verification level. */
function checkSourceMatchesLevel(entry: VoidFields, ctx: RefineCtx): void {
  const allowed = ALLOWED_SOURCE_TYPES[entry.verificationLevel];
  const cited = [
    { type: entry.source.type, path: ["source", "type"] },
    ...(entry.additionalSources ?? []).map((source, index) => ({
      type: source.type,
      path: ["additionalSources", index, "type"],
    })),
  ];
  for (const { type, path } of cited) {
    if (!allowed.includes(type)) {
      addRuleIssue(ctx, "V4", `${entry.verificationLevel} voids need sources of type ${allowed.join(" | ")}; got ${type}`, path);
    }
  }
}

/**
 * V12: one citation per document. A URL repeated across `source` and `additionalSources`
 * must be merged into one citation whose `reference` lists every section and page.
 * Each repeat after the first is reported at its own `url`.
 */
function checkRepeatedUrls(entry: VoidFields, ctx: RefineCtx): void {
  const cited = [
    { url: entry.source.url, path: ["source", "url"] },
    ...(entry.additionalSources ?? []).map((source, index) => ({
      url: source.url,
      path: ["additionalSources", index, "url"],
    })),
  ];
  const seen = new Set<string>();
  for (const { url, path } of cited) {
    if (url === undefined) continue;
    const key = citedDocumentKey(url);
    if (seen.has(key)) {
      addRuleIssue(
        ctx,
        "V12",
        `void "${entry.id}" cites ${url} more than once: merge them into one citation whose reference lists every page`,
        path,
      );
    }
    seen.add(key);
  }
}

/** V6: fastener and tool sizes only on OEM-documented voids. */
function checkFastenerNotes(entry: VoidFields, ctx: RefineCtx): void {
  if (entry.fastenerNotes !== undefined && entry.verificationLevel !== "oem_documented") {
    addRuleIssue(ctx, "V6", "fastenerNotes are only allowed on oem_documented voids", ["fastenerNotes"]);
  }
}

/** Element ids the pages already use; void ids become card anchors (`#<void-id>`). */
export const RESERVED_ANCHOR_IDS: readonly string[] = ["main", "theme-init", "list-heading", "omnibox"];
/** Zone links (#zone-…) and the names on the drawing (#name-<void-id>). */
const RESERVED_PREFIXES = ["zone-", "name-"];
/** The cards' headings (<void-id>-name). */
const HEADING_SUFFIX = "-name";

/** V7: an id that cannot clash with another anchor on the page. */
function checkAnchorId(entry: VoidFields, ctx: RefineCtx): void {
  const { id } = entry;
  if (RESERVED_ANCHOR_IDS.includes(id) || RESERVED_PREFIXES.some((prefix) => id.startsWith(prefix)) || id.endsWith(HEADING_SUFFIX)) {
    addRuleIssue(ctx, "V7", `void id "${id}" clashes with a page anchor`, ["id"]);
  }
}

/** V7: ordered year range, unique tools, unique applicable powertrains, safe anchor id. */
function checkInternalConsistency(entry: VoidFields, ctx: RefineCtx): void {
  checkAnchorId(entry, ctx);
  const years = entry.appliesTo?.years;
  if (years !== undefined && years.start > years.end) {
    addRuleIssue(ctx, "V7", "appliesTo.years.start must be ≤ end", ["appliesTo", "years"]);
  }
  if (findDuplicates(entry.tools ?? []).length > 0) {
    addRuleIssue(ctx, "V7", "tools must be unique", ["tools"]);
  }
  if (findDuplicates(entry.appliesTo?.powertrains ?? []).length > 0) {
    addRuleIssue(ctx, "V7", "appliesTo.powertrains must be unique", ["appliesTo", "powertrains"]);
  }
}

/** V13: a pin points into the void's own zone, at a side its area has. */
function checkPin(entry: VoidFields, ctx: RefineCtx): void {
  const { area, otherArea, side } = entry.pin;
  for (const [key, value] of [["area", area], ["otherArea", otherArea]] as const) {
    if (value === undefined) continue;
    if (PIN_AREA_ZONES[value] !== entry.zone) {
      addRuleIssue(ctx, "V13", `pin ${key} "${value}" is in ${PIN_AREA_ZONES[value]}, not ${entry.zone}`, ["pin", key]);
    }
    if (!hasPinSide(value, side)) {
      addRuleIssue(ctx, "V13", `pin ${key} "${value}" has no "${side}" side`, ["pin", "side"]);
    }
  }
  if (area === otherArea) addRuleIssue(ctx, "V13", "pin.otherArea must differ from pin.area", ["pin", "otherArea"]);
}

export const VoidSchema = VoidObject.superRefine((entry, ctx) => {
  checkHazards(entry, ctx);
  checkSourceMatchesLevel(entry, ctx);
  checkRepeatedUrls(entry, ctx);
  checkFastenerNotes(entry, ctx);
  checkInternalConsistency(entry, ctx);
  checkPin(entry, ctx);
});
export type Void = z.infer<typeof VoidSchema>;

/** V7: void ids unique within one file. */
export function checkUniqueVoidIds(voids: readonly Void[], ctx: RefineCtx): void {
  for (const id of findDuplicates(voids.map((entry) => entry.id))) {
    addRuleIssue(ctx, "V7", `duplicate void id "${id}"`, ["voids"]);
  }
}

/** Flags every void whose verification level is not in `allowed`. */
export function checkVoidLevels(
  voids: readonly Void[],
  allowed: readonly VerificationLevel[],
  rule: RuleCode,
  ctx: RefineCtx,
): void {
  voids.forEach((entry, index) => {
    if (!allowed.includes(entry.verificationLevel)) {
      addRuleIssue(ctx, rule, `verificationLevel must be ${allowed.join(" or ")} in this file`, [
        "voids",
        index,
        "verificationLevel",
      ]);
    }
  });
}
