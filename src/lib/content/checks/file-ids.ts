import type { Generation, VehicleProfile } from "@/schemas/vehicle";
import { VEHICLE_BASENAME_PATTERN, fileStem, vehiclePathParts } from "../layout";
import type { ContentIssue, ContentSet, ParsedFile } from "../types";
import { contentIssue } from "./issue";

function checkStem(file: ParsedFile<{ id: string }>): ContentIssue[] {
  const stem = fileStem(file.relPath);
  return stem === file.data.id
    ? []
    : [contentIssue(file.relPath, "X1", `file name "${stem}.json" must equal id "${file.data.id}"`, "id")];
}

function checkBasename(relPath: string, basename: string, generation: Generation): ContentIssue[] {
  const match = VEHICLE_BASENAME_PATTERN.exec(basename);
  if (match === null) {
    return [contentIssue(relPath, "X1", "file name must look like <yearStart>-<yearEnd|present>-<gen>.json")];
  }
  const [, start, end] = match;
  const expectedEnd = generation.yearEnd === null ? "present" : String(generation.yearEnd);
  if (start === String(generation.yearStart) && end === expectedEnd) return [];
  return [
    contentIssue(
      relPath,
      "X1",
      `file name years "${start}-${end}" must match generation ${generation.yearStart}-${expectedEnd}`,
      "generation",
    ),
  ];
}

function checkVehiclePath(file: ParsedFile<VehicleProfile>): ContentIssue[] {
  const parts = vehiclePathParts(file.relPath);
  if (parts === null) return [];
  const profile = file.data;
  const expectedId = `${parts.make}/${parts.model}/${parts.basename}`;
  const mismatches: ContentIssue[] = [
    ...(profile.id === expectedId ? [] : [contentIssue(file.relPath, "X1", `id must be "${expectedId}"`, "id")]),
    ...(profile.make === parts.make
      ? []
      : [contentIssue(file.relPath, "X1", `make must equal its directory "${parts.make}"`, "make")]),
    ...(profile.model === parts.model
      ? []
      : [contentIssue(file.relPath, "X1", `model must equal its directory "${parts.model}"`, "model")]),
  ];
  return [...mismatches, ...checkBasename(file.relPath, parts.basename, profile.generation)];
}

/** X1: file paths match ids. */
export function checkFileIds(content: ContentSet): ContentIssue[] {
  return [
    ...content.baselines.flatMap(checkStem),
    ...content.platforms.flatMap(checkStem),
    ...content.vehicles.flatMap(checkVehiclePath),
  ];
}
