import type { Platform } from "@/schemas/platform";
import type { Registry } from "@/schemas/registry";
import type { VehicleProfile } from "@/schemas/vehicle";
import { REGISTRY_PATH } from "../layout";
import type { ContentIssue, ContentSet, CrossCheckResult, ParsedFile } from "../types";
import { contentIssue } from "./issue";

type VehicleFile = ParsedFile<VehicleProfile>;

function checkMakeModel(file: VehicleFile, registry: Registry): ContentIssue[] {
  const make = registry.makes.find((entry) => entry.id === file.data.make);
  if (make === undefined) {
    return [contentIssue(file.relPath, "X3", `make "${file.data.make}" is not in the registry`, "make")];
  }
  if (!make.models.some((model) => model.id === file.data.model)) {
    return [contentIssue(file.relPath, "X3", `model "${file.data.model}" is not in the registry under "${make.id}"`, "model")];
  }
  return [];
}

/** X3: every profile's make and model exist in the registry. */
export function checkRegistryReferences(content: ContentSet): CrossCheckResult {
  const registry = content.registry;
  if (registry === null) {
    return {
      errors: content.vehicles.map((file) =>
        contentIssue(file.relPath, "X3", `${REGISTRY_PATH} is missing, so make and model cannot be checked`, "make"),
      ),
      warnings: [contentIssue(REGISTRY_PATH, "X3", "registry not found: search and the home page will list no models")],
    };
  }
  return { errors: content.vehicles.flatMap((file) => checkMakeModel(file, registry.data)), warnings: [] };
}

/** X4: the platform covers the profile's body type and every excluded void exists. */
function checkPlatformFit(file: VehicleFile, platform: Platform): ContentIssue[] {
  const bodyTypeIssue = platform.bodyTypes.includes(file.data.bodyType)
    ? []
    : [contentIssue(file.relPath, "X4", `platform "${platform.id}" does not list body type "${file.data.bodyType}"`, "bodyType")];
  const platformVoidIds = new Set(platform.voids.map((entry) => entry.id));
  const unknownExclusions = (file.data.excludedPlatformVoids ?? [])
    .filter((id) => !platformVoidIds.has(id))
    .map((id) => contentIssue(file.relPath, "X4", `platform "${platform.id}" has no void "${id}"`, "excludedPlatformVoids"));
  return [...bodyTypeIssue, ...unknownExclusions];
}

/** X5: profile void ids do not collide with platform void ids. */
function checkVoidCollisions(file: VehicleFile, platform: Platform): ContentIssue[] {
  const platformVoidIds = new Set(platform.voids.map((entry) => entry.id));
  return file.data.voids
    .filter((entry) => platformVoidIds.has(entry.id))
    .map((entry) => contentIssue(file.relPath, "X5", `void id "${entry.id}" is also used by platform "${platform.id}"`, "voids"));
}

/** X6: the profile resolves to at least one vehicle or platform void. */
function checkResolvedVoids(file: VehicleFile, platform: Platform | undefined): ContentIssue[] {
  const excluded = new Set(file.data.excludedPlatformVoids ?? []);
  const platformCount = (platform?.voids ?? []).filter((entry) => !excluded.has(entry.id)).length;
  return file.data.voids.length + platformCount > 0
    ? []
    : [contentIssue(file.relPath, "X6", "profile resolves to no vehicle or platform voids", "voids")];
}

function checkProfilePlatform(file: VehicleFile, platforms: ReadonlyMap<string, Platform>): ContentIssue[] {
  const { platformId } = file.data;
  const platform = platformId === undefined ? undefined : platforms.get(platformId);
  if (platformId !== undefined && platform === undefined) {
    // X6 is skipped here: it cannot be judged until the platform resolves.
    return [contentIssue(file.relPath, "X4", `platform "${platformId}" not found in platforms/`, "platformId")];
  }
  if (platform === undefined) return checkResolvedVoids(file, undefined);
  return [...checkPlatformFit(file, platform), ...checkVoidCollisions(file, platform), ...checkResolvedVoids(file, platform)];
}

/** X4–X6 errors, plus X10 warnings for platforms no profile references. */
export function checkPlatformReferences(content: ContentSet): CrossCheckResult {
  const platforms = new Map(content.platforms.map((file) => [file.data.id, file.data]));
  const referenced = new Set(content.vehicles.map((file) => file.data.platformId));
  return {
    errors: content.vehicles.flatMap((file) => checkProfilePlatform(file, platforms)),
    warnings: content.platforms
      .filter((file) => !referenced.has(file.data.id))
      .map((file) => contentIssue(file.relPath, "X10", "no vehicle profile references this platform")),
  };
}
