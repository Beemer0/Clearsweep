import type { VehicleProfile } from "@/schemas/vehicle";
import { MAX_SPOTS } from "@/lib/spots";
import type { ContentIssue, ContentSet } from "../types";
import { contentIssue } from "./issue";

function checkCount(relPath: string, count: number): ContentIssue[] {
  return count <= MAX_SPOTS ? [] : [contentIssue(relPath, "X11", `the drawing has room for ${MAX_SPOTS} spots, got ${count}`, "voids")];
}

function spotCount(profile: VehicleProfile, content: ContentSet): number {
  const excluded = new Set(profile.excludedPlatformVoids ?? []);
  const platform = content.platforms.find((entry) => entry.data.id === profile.platformId)?.data;
  return profile.voids.length + (platform?.voids ?? []).filter((entry) => !excluded.has(entry.id)).length;
}

/** X11: the spots on a page fit its drawing: a guide's own, or a profile's together with its platform's. */
export function checkSpots(content: ContentSet): ContentIssue[] {
  return [
    ...content.baselines.flatMap((file) => checkCount(file.relPath, file.data.voids.length)),
    ...content.vehicles.flatMap((file) => checkCount(file.relPath, spotCount(file.data, content))),
  ];
}
