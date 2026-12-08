import { VERIFICATION_LEVELS, type VerificationLevel } from "@/schemas/enums";
import type { Void } from "@/schemas/void";
import type { ContentSet } from "./content/types";

/** Profiles not reviewed for this long count as "due for re-review" (docs/PRD.md §11, Freshness). */
export const REVIEW_INTERVAL_MONTHS = 24;

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const MONTHS_PER_YEAR = 12;

/** Repository-side coverage and integrity counts for the About page (PRD FR-9). No usage data. */
export interface CoverageSummary {
  readonly profiles: number;
  readonly platforms: number;
  readonly baselines: number;
  readonly voids: number;
  readonly voidsByLevel: Readonly<Record<VerificationLevel, number>>;
  readonly profilesDueForReview: number;
}

/**
 * The ISO date `months` before `isoDate`, keeping the day of the month. The result can name a day
 * that does not exist (2026-02-31), which still sorts correctly against real dates as a string.
 */
export function monthsBefore(isoDate: string, months: number): string {
  const match = ISO_DATE.exec(isoDate);
  if (match === null) throw new Error(`expected a YYYY-MM-DD date, got "${isoDate}"`);
  const [, year = "", month = "", day = ""] = match;
  const monthIndex = Number(year) * MONTHS_PER_YEAR + (Number(month) - 1) - months;
  const shiftedYear = Math.floor(monthIndex / MONTHS_PER_YEAR);
  const shiftedMonth = (monthIndex % MONTHS_PER_YEAR) + 1;
  return `${String(shiftedYear).padStart(4, "0")}-${String(shiftedMonth).padStart(2, "0")}-${day}`;
}

function countByLevel(voids: readonly Void[]): Record<VerificationLevel, number> {
  const counts = Object.fromEntries(VERIFICATION_LEVELS.map((level) => [level, 0])) as Record<VerificationLevel, number>;
  return voids.reduce(
    (totals, entry) => ({ ...totals, [entry.verificationLevel]: totals[entry.verificationLevel] + 1 }),
    counts,
  );
}

/** Counts every content file's own voids (not the merged per-page lists) as of `today` (YYYY-MM-DD). */
export function summarizeCoverage(content: ContentSet, today: string): CoverageSummary {
  const reviewCutoff = monthsBefore(today, REVIEW_INTERVAL_MONTHS);
  const voids = [...content.baselines, ...content.platforms, ...content.vehicles].flatMap((file) => file.data.voids);
  return {
    profiles: content.vehicles.length,
    platforms: content.platforms.length,
    baselines: content.baselines.length,
    voids: voids.length,
    voidsByLevel: countByLevel(voids),
    profilesDueForReview: content.vehicles.filter((file) => file.data.lastReviewed <= reviewCutoff).length,
  };
}
