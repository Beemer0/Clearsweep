import { describe, expect, it } from "vitest";
import { HAZARDS, hasSafetyAlert, hazardTone, orderHazards } from "@/lib/hazards";
import { SAFETY_HAZARDS } from "@/schemas/enums";

describe("hazards", () => {
  it("orders hazards most severe first", () => {
    expect(orderHazards(["sharp_sheet_metal", "ev_high_voltage", "hot_components", "srs_airbag_wiring"])).toEqual([
      "ev_high_voltage",
      "srs_airbag_wiring",
      "hot_components",
      "sharp_sheet_metal",
    ]);
  });

  it.each([
    [["none_noted"], "none"],
    [["sharp_sheet_metal", "blind_reach_sharps"], "warning"],
    [["hot_components", "fuel_lines"], "danger"],
  ] as const)("%j → %s", (hazards, tone) => {
    expect(hazardTone(hazards)).toBe(tone);
  });

  it("treats only none_noted as no safety alert", () => {
    expect(hasSafetyAlert(["none_noted"])).toBe(false);
    expect(hasSafetyAlert(["blind_reach_sharps"])).toBe(true);
  });

  it("has copy for every hazard and never calls a location safe", () => {
    for (const hazard of SAFETY_HAZARDS) {
      expect(HAZARDS[hazard].caution.length).toBeGreaterThan(20);
      expect(HAZARDS[hazard].caution.toLowerCase()).not.toMatch(/\bsafe\b/);
    }
  });
});
