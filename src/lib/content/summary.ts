import { VERIFICATION_LEVELS, type VerificationLevel } from "@/schemas/enums";
import type { Void } from "@/schemas/void";
import type { ContentSet } from "./types";

export interface ContentSummary {
  readonly baselines: number;
  readonly platforms: number;
  readonly vehicles: number;
  readonly makes: number;
  readonly models: number;
  readonly voidsByLevel: Readonly<Record<VerificationLevel, number>>;
}

function countByLevel(voids: readonly Void[]): Record<VerificationLevel, number> {
  const entries = VERIFICATION_LEVELS.map(
    (level) => [level, voids.filter((entry) => entry.verificationLevel === level).length] as const,
  );
  return Object.fromEntries(entries) as Record<VerificationLevel, number>;
}

export function summarizeContent(content: ContentSet): ContentSummary {
  const makes = content.registry?.data.makes ?? [];
  const allVoids = [
    ...content.baselines.flatMap((file) => file.data.voids),
    ...content.platforms.flatMap((file) => file.data.voids),
    ...content.vehicles.flatMap((file) => file.data.voids),
  ];
  return {
    baselines: content.baselines.length,
    platforms: content.platforms.length,
    vehicles: content.vehicles.length,
    makes: makes.length,
    models: makes.reduce((total, make) => total + make.models.length, 0),
    voidsByLevel: countByLevel(allVoids),
  };
}
