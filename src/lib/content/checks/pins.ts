import type { VehicleProfile } from "@/schemas/vehicle";
import { MAX_PINS } from "@/lib/pins";
import type { ContentIssue, ContentSet, ParsedFile } from "../types";
import { contentIssue } from "./issue";

function checkProfilePins(file: ParsedFile<VehicleProfile>, content: ContentSet): ContentIssue[] {
  const excluded = new Set(file.data.excludedPlatformVoids ?? []);
  const platform = content.platforms.find((entry) => entry.data.id === file.data.platformId)?.data;
  const voids = [...file.data.voids, ...(platform?.voids ?? []).filter((entry) => !excluded.has(entry.id))];
  const missing = voids.filter((entry) => entry.pin === undefined).map((entry) => entry.id);
  const pinned = voids.length - missing.length;
  if (pinned === 0) return [];
  if (missing.length > 0) {
    return [contentIssue(file.relPath, "X11", `some voids have a pin and these do not: ${missing.join(", ")}`, "voids")];
  }
  return pinned <= MAX_PINS ? [] : [contentIssue(file.relPath, "X11", `the schematic has room for ${MAX_PINS} pins, got ${pinned}`, "voids")];
}

/** X11: a profile's voids (its own and its platform's) all have a pin or none does, and the pins fit. */
export function checkPins(content: ContentSet): ContentIssue[] {
  return content.vehicles.flatMap((file) => checkProfilePins(file, content));
}
