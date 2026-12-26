import { describe, expect, it } from "vitest";
import { VoidSchema } from "@/schemas/void";
import { fieldNoteSource, generalSource, makeVoid, oemSource, omit } from "../support/factories";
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

  describe("pin (V13)", () => {
    const pin = { area: "cargo_area", side: "not_stated", label: "Floor bin" } as const;

    it("accepts a pin in the void's own zone, and needs one", () => {
      expect(VoidSchema.safeParse(makeVoid({ pin })).success).toBe(true);
      expect(VoidSchema.safeParse(omit(makeVoid(), "pin")).success).toBe(false);
    });

    it("rejects a pin area that belongs to another zone", () => {
      expect(rulesOf(VoidSchema.safeParse(makeVoid({ pin: { ...pin, area: "rear_seat" } })))).toEqual(["V13"]);
    });

    it("accepts a second area of the same zone, for a card that covers two places", () => {
      expect(VoidSchema.safeParse(makeVoid({ pin: { ...pin, otherArea: "tailgate" } })).success).toBe(true);
    });

    it("rejects a second area that repeats the first or belongs to another zone", () => {
      expect(rulesOf(VoidSchema.safeParse(makeVoid({ pin: { ...pin, otherArea: "cargo_area" } })))).toEqual(["V13"]);
      expect(rulesOf(VoidSchema.safeParse(makeVoid({ pin: { ...pin, otherArea: "under_rear" } })))).toEqual(["V13"]);
    });

    it("rejects a door in the center of the vehicle", () => {
      const door = { ...pin, area: "front_doors" } as const;

      expect(rulesOf(VoidSchema.safeParse(makeVoid({ zone: "doors_pillars_rockers", pin: { ...door, side: "center" } })))).toEqual(["V13"]);
      expect(VoidSchema.safeParse(makeVoid({ zone: "doors_pillars_rockers", pin: { ...door, side: "both" } })).success).toBe(true);
    });

    it("rejects a front console on one side of the vehicle", () => {
      const console = { ...pin, area: "front_console" } as const;

      expect(rulesOf(VoidSchema.safeParse(makeVoid({ zone: "dash_console", pin: { ...console, side: "driver" } })))).toEqual(["V13"]);
      expect(VoidSchema.safeParse(makeVoid({ zone: "dash_console", pin: { ...console, side: "center" } })).success).toBe(true);
    });

    it.each([
      ["pillars", "doors_pillars_rockers"],
      ["rockers", "doors_pillars_rockers"],
      ["cargo_front", "cargo_trunk_quarters"],
      ["bumpers", "undercarriage_bumpers"],
    ] as const)("accepts the %s area, which body-type guides use, in %s", (area, zone) => {
      const entry = makeVoid({ zone, verificationLevel: "general_anatomy", source: generalSource(), pin: { ...pin, area, side: "both" } });
      expect(VoidSchema.safeParse(entry).success).toBe(true);
    });

    it.each(["pillars", "rockers"] as const)("rejects %s in the center of the vehicle", (area) => {
      const entry = makeVoid({ zone: "doors_pillars_rockers", pin: { ...pin, area, side: "center" } });
      expect(rulesOf(VoidSchema.safeParse(entry))).toEqual(["V13"]);
    });

    it("needs the side spelled out, even when the source does not state it", () => {
      expect(VoidSchema.safeParse({ ...makeVoid(), pin: { area: "cargo_area", label: "Floor bin" } }).success).toBe(false);
    });

    it("keeps the label short enough for one line of the list", () => {
      expect(VoidSchema.safeParse(makeVoid({ pin: { ...pin, label: "x".repeat(29) } })).success).toBe(false);
      expect(VoidSchema.safeParse(makeVoid({ pin: { ...pin, label: " " } })).success).toBe(false);
    });
  });

  describe("brief", () => {
    it("is required, and holds one line of at most 90 characters", () => {
      expect(VoidSchema.safeParse(omit(makeVoid(), "brief")).success).toBe(false);
      expect(VoidSchema.safeParse(makeVoid({ brief: "x".repeat(90) })).success).toBe(true);
      expect(VoidSchema.safeParse(makeVoid({ brief: "x".repeat(91) })).success).toBe(false);
      expect(VoidSchema.safeParse(makeVoid({ brief: "  " })).success).toBe(false);
      expect(VoidSchema.safeParse(makeVoid({ brief: "Lift the lid.\nLook inside." })).success).toBe(false);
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
      ["an id that looks like a card heading", makeVoid({ id: "glovebox-name" })],
      ["an id that looks like a name on the drawing", makeVoid({ id: "name-glovebox" })],
    ])("rejects %s", (_label, entry) => {
      expect(rulesOf(VoidSchema.safeParse(entry))).toContain("V7");
    });
  });

  describe("number of additional sources", () => {
    const sources = (count: number) =>
      Array.from({ length: count }, (_, index) => oemSource({ url: `https://example.com/specs/${index}.pdf` }));

    it("accepts seven, enough for one spec sheet per model year next to the guides and manuals", () => {
      expect(VoidSchema.safeParse(makeVoid({ additionalSources: sources(7) })).success).toBe(true);
    });

    it("rejects eight", () => {
      const result = VoidSchema.safeParse(makeVoid({ additionalSources: sources(8) }));

      expect(result.success).toBe(false);
      expect(result.error?.issues[0]?.path).toEqual(["additionalSources"]);
    });
  });

  describe("one citation per URL (V12)", () => {
    const MANUAL_URL = "https://example.com/manuals/example-model.pdf";
    const OTHER_URL = "https://example.com/press/example-model";
    const manual = (reference: string) => oemSource({ url: MANUAL_URL, reference });

    it.each([
      ["distinct URLs", makeVoid({ source: manual("p. 1"), additionalSources: [oemSource({ url: OTHER_URL })] })],
      ["citations without a URL", makeVoid({ additionalSources: [oemSource({ reference: "Storage, p. 40" })] })],
      [
        "field notes, which never carry a URL",
        makeVoid({
          verificationLevel: "community_verified",
          source: fieldNoteSource(),
          additionalSources: [fieldNoteSource({ noteId: "FN-D4E5F6" })],
        }),
      ],
      ["URLs that differ only in the query", makeVoid({ source: manual("p. 1"), additionalSources: [oemSource({ url: `${MANUAL_URL}?year=2020` })] })],
    ])("accepts %s", (_label, entry) => {
      expect(VoidSchema.safeParse(entry).success).toBe(true);
    });

    it("rejects an additional source that repeats the primary URL, naming the void and the URL", () => {
      const entry = makeVoid({ id: "example-bin", source: manual("p. 12"), additionalSources: [manual("p. 40")] });

      const result = VoidSchema.safeParse(entry);

      expect(rulesOf(result)).toEqual(["V12"]);
      const issue = result.error?.issues[0];
      expect(issue?.path).toEqual(["additionalSources", 0, "url"]);
      expect(issue?.message).toContain('void "example-bin"');
      expect(issue?.message).toContain(MANUAL_URL);
    });

    it("rejects two additional sources that share a URL", () => {
      const entry = makeVoid({ additionalSources: [oemSource({ url: OTHER_URL }), manual("p. 3"), manual("p. 9")] });

      const result = VoidSchema.safeParse(entry);

      expect(rulesOf(result)).toEqual(["V12"]);
      expect(result.error?.issues[0]?.path).toEqual(["additionalSources", 2, "url"]);
    });

    it("reports every repeat after the first citation", () => {
      const entry = makeVoid({ source: manual("p. 1"), additionalSources: [manual("p. 2"), manual("p. 3")] });

      const paths = VoidSchema.safeParse(entry).error?.issues.map((issue) => issue.path);

      expect(paths).toEqual([
        ["additionalSources", 0, "url"],
        ["additionalSources", 1, "url"],
      ]);
    });

    it.each([
      ["only its #fragment", `${MANUAL_URL}#page=40`],
      ["only the case of its host", "https://EXAMPLE.com/manuals/example-model.pdf"],
    ])("treats a URL that differs in %s as the same document", (_label, url) => {
      const entry = makeVoid({ source: manual("p. 1"), additionalSources: [oemSource({ url })] });

      expect(rulesOf(VoidSchema.safeParse(entry))).toEqual(["V12"]);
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
