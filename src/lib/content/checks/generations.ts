import type { VehicleProfile } from "@/schemas/vehicle";
import type { ContentIssue, ContentSet, ParsedFile } from "../types";
import { contentIssue, groupBy } from "./issue";

type VehicleFile = ParsedFile<VehicleProfile>;

const lastYear = (file: VehicleFile) => file.data.generation.yearEnd ?? Number.POSITIVE_INFINITY;

function findOverlaps(files: readonly VehicleFile[]): ContentIssue[] {
  const sorted = [...files].sort((a, b) => a.data.generation.yearStart - b.data.generation.yearStart);
  return sorted.flatMap((file, index) => {
    const earlier = sorted.slice(0, index).find((other) => lastYear(other) >= file.data.generation.yearStart);
    return earlier === undefined
      ? []
      : [contentIssue(file.relPath, "X7", `model years overlap with ${earlier.relPath}`, "generation")];
  });
}

/** X7: generation ranges of one model do not overlap. */
export function checkGenerationOverlap(content: ContentSet): ContentIssue[] {
  const byModel = groupBy(content.vehicles, (file) => `${file.data.make}/${file.data.model}`);
  return [...byModel.values()].flatMap(findOverlaps);
}
