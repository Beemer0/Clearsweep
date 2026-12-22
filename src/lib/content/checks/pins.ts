import type { VehicleProfile } from "@/schemas/vehicle";
import type { Void } from "@/schemas/void";
import { MAX_PINS } from "@/lib/pins";
import type { ContentIssue, ContentSet, ParsedFile } from "../types";
import { contentIssue } from "./issue";

function checkEveryVoidPinned(file: ParsedFile<{ readonly voids: readonly Void[] }>): ContentIssue[] {
  const missing = file.data.voids.filter((entry) => entry.pin === undefined).map((entry) => entry.id);
  return missing.length === 0 ? [] : [contentIssue(file.relPath, "X11", `these voids have no pin: ${missing.join(", ")}`, "voids")];
}

function checkPinCount(file: ParsedFile<VehicleProfile>, content: ContentSet): ContentIssue[] {
  const excluded = new Set(file.data.excludedPlatformVoids ?? []);
  const platform = content.platforms.find((entry) => entry.data.id === file.data.platformId)?.data;
  const shared = (platform?.voids ?? []).filter((entry) => !excluded.has(entry.id));
  const count = file.data.voids.length + shared.length;
  return count <= MAX_PINS ? [] : [contentIssue(file.relPath, "X11", `the schematic has room for ${MAX_PINS} pins, got ${count}`, "voids")];
}

/** X11: every vehicle and platform void has a pin, and a profile's pins (its own and its platform's) fit the schematic. */
export function checkPins(content: ContentSet): ContentIssue[] {
  return [
    ...[...content.vehicles, ...content.platforms].flatMap(checkEveryVoidPinned),
    ...content.vehicles.flatMap((file) => checkPinCount(file, content)),
  ];
}
