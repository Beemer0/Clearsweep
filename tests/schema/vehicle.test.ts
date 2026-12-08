import { describe, expect, it } from "vitest";
import { VehicleProfileSchema } from "@/schemas/vehicle";
import { fieldNoteSource, generalSource, makeVehicle, makeVoid, omit } from "../support/factories";
import { rulesOf } from "../support/rules";

describe("VehicleProfileSchema", () => {
  it("accepts a valid profile", () => {
    expect(VehicleProfileSchema.safeParse(makeVehicle()).success).toBe(true);
  });

  it("accepts a current generation (yearEnd null) with a void limited to later years", () => {
    const profile = makeVehicle({
      generation: { label: "4th generation", yearStart: 2025, yearEnd: null },
      voids: [makeVoid({ appliesTo: { years: { start: 2027, end: 2030 } } })],
    });
    expect(VehicleProfileSchema.safeParse(profile).success).toBe(true);
  });

  it("accepts a profile without a platform", () => {
    expect(VehicleProfileSchema.safeParse(omit(makeVehicle(), "platformId")).success).toBe(true);
  });

  it("rejects general_anatomy voids (V9)", () => {
    const entry = makeVoid({ verificationLevel: "general_anatomy", source: generalSource() });
    expect(rulesOf(VehicleProfileSchema.safeParse(makeVehicle({ voids: [entry] })))).toContain("V9");
  });

  it("rejects duplicate void ids (V7)", () => {
    expect(rulesOf(VehicleProfileSchema.safeParse(makeVehicle({ voids: [makeVoid(), makeVoid()] })))).toContain("V7");
  });

  describe("V10", () => {
    it.each([
      ["duplicate powertrains", makeVehicle({ powertrains: ["ICE", "ICE"] })],
      ["a generation that ends before it starts", makeVehicle({ generation: { label: "g", yearStart: 2024, yearEnd: 2019 } })],
      ["a general_reference identity source", makeVehicle({ identitySources: [generalSource()] })],
      ["a field_note identity source", makeVehicle({ identitySources: [fieldNoteSource()] })],
      [
        "a void for a powertrain the profile does not have",
        makeVehicle({ voids: [makeVoid({ appliesTo: { powertrains: ["EV"] } })] }),
      ],
      [
        "a void year range outside the generation",
        makeVehicle({ voids: [makeVoid({ appliesTo: { years: { start: 2018, end: 2020 } } })] }),
      ],
      [
        "excluded platform voids without a platform",
        makeVehicle({ platformId: undefined, excludedPlatformVoids: ["platform-rocker-cavity"] }),
      ],
      [
        "duplicate excluded platform voids",
        makeVehicle({ excludedPlatformVoids: ["platform-rocker-cavity", "platform-rocker-cavity"] }),
      ],
    ])("rejects %s", (_label, profile) => {
      expect(rulesOf(VehicleProfileSchema.safeParse(profile))).toContain("V10");
    });
  });

  it("rejects a profile without identity sources", () => {
    expect(VehicleProfileSchema.safeParse(makeVehicle({ identitySources: [] })).success).toBe(false);
  });
});
