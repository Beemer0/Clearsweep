import { describe, expect, it } from "vitest";
import { monthsBefore, summarizeCoverage } from "@/lib/coverage";
import type { ContentSet } from "@/lib/content/types";
import { validateContent } from "@/lib/content/validate";
import { DATE, fieldNoteSource, makeValidTree, makeVehicle, makeVoid, withFile } from "../support/factories";

const OLDER_ID = "example-make/example-model/2013-2018-gen2";

/** The valid tree (6 baselines × 6 general_anatomy voids, 1 platform void, 1 profile void) plus an older profile. */
function contentWithOlderProfile(lastReviewed: string): ContentSet {
  const older = makeVehicle({
    id: OLDER_ID,
    generation: { label: "2nd generation", yearStart: 2013, yearEnd: 2018 },
    voids: [makeVoid({ id: "field-note-void", verificationLevel: "community_verified", source: fieldNoteSource() })],
    lastReviewed,
  });
  const result = validateContent(withFile(makeValidTree(), `vehicles/${OLDER_ID}.json`, older));
  if (result.content === null) throw new Error(`fixture invalid: ${JSON.stringify(result.errors)}`);
  return result.content;
}

describe("summarizeCoverage", () => {
  it("counts profiles, platforms, guides and voids by verification level", () => {
    const summary = summarizeCoverage(contentWithOlderProfile(DATE), DATE);

    expect(summary).toEqual({
      profiles: 2,
      platforms: 1,
      baselines: 6,
      voids: 39,
      voidsByLevel: { oem_documented: 2, general_anatomy: 36, community_verified: 1 },
      profilesDueForReview: 0,
    });
  });

  it("counts a profile as due for re-review once 24 months have passed", () => {
    expect(summarizeCoverage(contentWithOlderProfile("2024-12-07"), "2026-12-07").profilesDueForReview).toBe(1);
    expect(summarizeCoverage(contentWithOlderProfile("2024-12-08"), "2026-12-07").profilesDueForReview).toBe(0);
  });
});

describe("monthsBefore", () => {
  it.each([
    ["2026-12-07", 24, "2024-12-07"],
    ["2026-01-15", 1, "2025-12-15"],
    ["2026-03-31", 1, "2026-02-31"], // not a real day, but it still sorts between Feb 28 and Mar 1
  ])("%s minus %i months is %s", (date, months, expected) => {
    expect(monthsBefore(date, months)).toBe(expected);
  });

  it("rejects a date that is not YYYY-MM-DD", () => {
    expect(() => monthsBefore("07/12/2026", 24)).toThrow(/YYYY-MM-DD/);
  });
});
