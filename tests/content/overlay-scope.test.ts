import { describe, expect, it } from "vitest";
import { getCatalog } from "@/lib/catalog";
import { resolveGuideVoids } from "@/lib/resolve";
import { OVERLAY_BASELINE_ID, hasHighVoltage } from "@/schemas/enums";

const HIGH_VOLTAGE_CARDS = [
  "hv-under-hood-cables",
  "hv-battery-center-console",
  "hv-battery-rear-seat-floor",
  "hv-battery-luggage",
  "hv-underbody-battery-cables",
];
const FRUNK_CARD = "hv-frunk";

function overlayCardIds(): Set<string> {
  const overlay = getCatalog().baselines.find((entry) => entry.baseline.id === OVERLAY_BASELINE_ID);
  if (overlay === undefined) throw new Error("committed content has no EV/Hybrid overlay");
  return new Set(overlay.baseline.voids.map((entry) => entry.id));
}

/** The committed EV/Hybrid overlay follows the profile's powertrains. */
describe("committed EV/Hybrid overlay scope", () => {
  it("scopes the high-voltage cards to Hybrid and EV, and the frunk to EV", () => {
    const overlay = getCatalog().baselines.find((entry) => entry.baseline.id === OVERLAY_BASELINE_ID)?.baseline;
    const scopeOf = (id: string) => overlay?.voids.find((entry) => entry.id === id)?.appliesTo?.powertrains;

    for (const id of HIGH_VOLTAGE_CARDS) expect(scopeOf(id), id).toEqual(["Hybrid", "EV"]);
    expect(scopeOf(FRUNK_CARD)).toEqual(["EV"]);
    expect(overlay?.voids.every((entry) => entry.appliesTo?.powertrains !== undefined)).toBe(true);
  });

  it("leaves the frunk card off every profile without an EV powertrain", () => {
    const withoutEv = getCatalog().profiles.filter(({ profile }) => !profile.powertrains.includes("EV"));
    const hybrids = withoutEv.filter(({ profile }) => hasHighVoltage(profile.powertrains));

    expect(hybrids.length).toBeGreaterThan(0);
    for (const { profile, voids } of withoutEv) {
      expect(voids.map((entry) => entry.id), profile.id).not.toContain(FRUNK_CARD);
    }
  });

  it("gives a vehicle with only a gas engine no overlay card", () => {
    const { baselines } = getCatalog();
    const overlayIds = overlayCardIds();
    const guideCards = resolveGuideVoids((id) => baselines.find(({ baseline }) => baseline.id === id)?.baseline, "pickup", ["ICE"]);

    expect(guideCards.length).toBeGreaterThan(0);
    expect(guideCards.filter(({ id }) => overlayIds.has(id))).toEqual([]);
  });
});
