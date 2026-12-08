import { describe, expect, it } from "vitest";
import { VoidSchema } from "@/schemas/void";
import { fieldNoteSource, generalSource, makeVoid, oemSource } from "../support/factories";
import { rulesOf } from "../support/rules";

describe("VoidSchema", () => {
  it.each([
    ["oem_documented with an OEM source", makeVoid()],
    ["community_verified with a field note", makeVoid({ verificationLevel: "community_verified", source: fieldNoteSource() })],
    ["general_anatomy with a general reference", makeVoid({ verificationLevel: "general_anatomy", source: generalSource() })],
    ["general_anatomy with an OEM source", makeVoid({ verificationLevel: "general_anatomy", source: oemSource() })],
    ["oem_documented with fastener notes", makeVoid({ fastenerNotes: "Two clips per OEM manual." })],
  ])("accepts %s", (_label, entry) => {
    expect(VoidSchema.safeParse(entry).success).toBe(true);
  });

  it("rejects unknown keys (V1)", () => {
    expect(rulesOf(VoidSchema.safeParse({ ...makeVoid(), hazards: ["none_noted"] }))).toContain("V1");
  });

  it("still runs refinements when the only shape problem is an unknown key", () => {
    const entry = { ...makeVoid({ safetyHazards: [] }), hazards: ["none_noted"] };

    expect(rulesOf(VoidSchema.safeParse(entry))).toEqual(["V1", "V3"]);
  });

  describe("safetyHazards (V3)", () => {
    it.each([
      ["no hazards", []],
      ["duplicate hazards", ["fuel_lines", "fuel_lines"]],
      ["none_noted alongside another hazard", ["none_noted", "fuel_lines"]],
    ] as const)("rejects %s", (_label, safetyHazards) => {
      expect(rulesOf(VoidSchema.safeParse(makeVoid({ safetyHazards: [...safetyHazards] })))).toContain("V3");
    });

    it("rejects an unknown hazard value", () => {
      expect(VoidSchema.safeParse({ ...makeVoid(), safetyHazards: ["airbag"] }).success).toBe(false);
    });
  });

  describe("verification level vs source type (V4)", () => {
    it.each([
      ["oem_documented with a general reference", makeVoid({ source: generalSource() })],
      ["oem_documented with a field note", makeVoid({ source: fieldNoteSource() })],
      ["community_verified with an OEM source", makeVoid({ verificationLevel: "community_verified" })],
      ["general_anatomy with a field note", makeVoid({ verificationLevel: "general_anatomy", source: fieldNoteSource() })],
      ["oem_documented with a general additional source", makeVoid({ additionalSources: [generalSource()] })],
    ])("rejects %s", (_label, entry) => {
      expect(rulesOf(VoidSchema.safeParse(entry))).toContain("V4");
    });
  });

  it("rejects fastener notes unless oem_documented (V6)", () => {
    const entry = makeVoid({
      verificationLevel: "community_verified",
      source: fieldNoteSource(),
      fastenerNotes: "T25 screws",
    });
    expect(rulesOf(VoidSchema.safeParse(entry))).toContain("V6");
  });

  describe("internal consistency (V7)", () => {
    it.each([
      ["a year range that ends before it starts", makeVoid({ appliesTo: { years: { start: 2022, end: 2020 } } })],
      ["duplicate tools", makeVoid({ tools: ["flashlight", "flashlight"] })],
      ["duplicate applicable powertrains", makeVoid({ appliesTo: { powertrains: ["ICE", "ICE"] } })],
      ["an id reserved by the page", makeVoid({ id: "main" })],
      ["an id that looks like a zone anchor", makeVoid({ id: "zone-dash-console" })],
      ["an id that looks like a card heading", makeVoid({ id: "glovebox-title" })],
    ])("rejects %s", (_label, entry) => {
      expect(rulesOf(VoidSchema.safeParse(entry))).toContain("V7");
    });
  });

  it("accepts card details: indicators, trim note and safety note", () => {
    const entry = makeVoid({
      safetyNote: "Per the owner's manual, keep the area clear of objects.",
      normalIndicators: ["Factory carpet edge tucked under trim"],
      anomalyIndicators: ["Fresh adhesive along the edge"],
      appliesTo: { trimNote: "If equipped" },
    });
    expect(VoidSchema.safeParse(entry).success).toBe(true);
  });

  it.each([
    ["no category", { ...makeVoid(), category: undefined }],
    ["an unknown category", { ...makeVoid(), category: "storage" }],
    ["an empty location path", makeVoid({ locationPath: [] })],
    ["a location path deeper than 5 levels", makeVoid({ locationPath: ["a", "b", "c", "d", "e", "f"] })],
    ["no inspection steps", makeVoid({ inspectionSteps: [] })],
    ["more than 8 inspection steps", makeVoid({ inspectionSteps: Array.from({ length: 9 }, (_, i) => `Step ${i}`) })],
    ["an unknown zone", { ...makeVoid(), zone: "roof" }],
    ["a blank title", makeVoid({ title: "   " })],
  ])("rejects %s", (_label, entry) => {
    expect(VoidSchema.safeParse(entry).success).toBe(false);
  });
});
