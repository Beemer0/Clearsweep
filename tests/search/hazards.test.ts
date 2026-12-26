import { describe, expect, it } from "vitest";
import { HAZARDS, hazardLine, hazardTone, orderHazards } from "@/lib/hazards";
import { ACCESS_LEVELS, SAFETY_HAZARDS } from "@/schemas/enums";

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

  it("has copy for every hazard and never calls a location safe", () => {
    for (const hazard of SAFETY_HAZARDS) {
      expect(HAZARDS[hazard].caution.length).toBeGreaterThan(20);
      expect(HAZARDS[hazard].caution.toLowerCase()).not.toMatch(/\bsafe\b/);
    }
  });
});

describe("hazardLine", () => {
  it.each([
    [["ev_high_voltage"], "visual_only", "voltage", "High voltage. Look, don't touch."],
    [["ev_high_voltage"], "specialist", "voltage", "High voltage. Look, don't touch."],
    [["ev_high_voltage", "blind_reach_sharps"], "no_tools", "voltage", "High voltage nearby. Don't touch orange cables."],
    [["srs_airbag_wiring"], "no_tools", "alert", "Airbag here. Don't pry or unplug."],
    [["fuel_lines"], "visual_only", "alert", "Fuel lines. No prying, no sparks."],
    [["hot_components"], "visual_only", "voltage", "Hot parts. Let them cool."],
    [["hot_components", "ev_high_voltage"], "visual_only", "voltage", "High voltage and hot parts. Look, don't touch."],
    [["srs_airbag_wiring", "ev_high_voltage"], "no_tools", "voltage", "High voltage and airbag nearby. Don't touch orange cables, don't pry."],
    [["fuel_lines", "hot_components"], "visual_only", "alert", "Fuel lines and hot parts. No prying, no sparks."],
  ] as const)("%j (%s) → one %s line", (hazards, access, kind, text) => {
    expect(hazardLine(hazards, access)).toMatchObject({ kind, text });
  });

  it.each([[["none_noted"]], [["blind_reach_sharps"]], [["sharp_sheet_metal", "blind_reach_sharps"]]] as const)("says nothing for %j: the steps and the printed card do", (hazards) => {
    expect(hazardLine(hazards, "no_tools")).toBeNull();
  });

  it("stays one short line for every combination, names every serious hazard and never says safe", () => {
    const serious = ["ev_high_voltage", "srs_airbag_wiring", "fuel_lines", "hot_components"] as const;
    const names = { ev_high_voltage: /high voltage/i, srs_airbag_wiring: /airbag/i, fuel_lines: /fuel/i, hot_components: /hot parts/i };
    for (let mask = 1; mask < 1 << serious.length; mask += 1) {
      const hazards = serious.filter((_, index) => (mask & (1 << index)) !== 0);
      for (const access of ACCESS_LEVELS) {
        const line = hazardLine(hazards, access);
        expect(line?.text.length).toBeLessThanOrEqual(95);
        expect(line?.text).not.toMatch(/\bsafe/i);
        for (const hazard of hazards) expect(line?.text).toMatch(names[hazard]);
      }
    }
  });
});
