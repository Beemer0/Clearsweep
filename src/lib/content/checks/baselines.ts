import { BASELINE_IDS, OVERLAY_BASELINE_ID, hasHighVoltage, type BaselineId } from "@/schemas/enums";
import type { Registry } from "@/schemas/registry";
import type { VehicleProfile } from "@/schemas/vehicle";
import type { ContentIssue, ContentSet, ParsedFile } from "../types";
import { contentIssue } from "./issue";

const baselinePath = (id: BaselineId) => `baselines/${id}.json`;

function vehicleNeeds(file: ParsedFile<VehicleProfile>, present: ReadonlySet<BaselineId>): ContentIssue[] {
  const missingBody = present.has(file.data.bodyType)
    ? []
    : [contentIssue(file.relPath, "X2", `needs ${baselinePath(file.data.bodyType)}`, "bodyType")];
  const needsOverlay = hasHighVoltage(file.data.powertrains) && !present.has(OVERLAY_BASELINE_ID);
  const missingOverlay = needsOverlay
    ? [contentIssue(file.relPath, "X2", `Hybrid/EV profiles need ${baselinePath(OVERLAY_BASELINE_ID)}`, "powertrains")]
    : [];
  return [...missingBody, ...missingOverlay];
}

function registryNeeds(registry: ParsedFile<Registry> | null, present: ReadonlySet<BaselineId>): ContentIssue[] {
  if (registry === null) return [];
  const used = new Set(registry.data.makes.flatMap((make) => make.models.map((model) => model.bodyType)));
  return [...used]
    .filter((bodyType) => !present.has(bodyType))
    .map((bodyType) =>
      contentIssue(registry.relPath, "X2", `models use body type "${bodyType}" but ${baselinePath(bodyType)} is missing`),
    );
}

/**
 * X2: all six baselines must exist, so every search has universal guidance to fall back on.
 * Files that depend on a missing baseline are flagged too, to show what breaks.
 */
export function checkBaselines(content: ContentSet): ContentIssue[] {
  const present = new Set(content.baselines.map((file) => file.data.id));
  return [
    ...BASELINE_IDS.filter((id) => !present.has(id)).map((id) =>
      contentIssue(baselinePath(id), "X2", `baseline "${id}" is missing: all six baselines are required`),
    ),
    ...registryNeeds(content.registry, present),
    ...content.vehicles.flatMap((file) => vehicleNeeds(file, present)),
  ];
}
