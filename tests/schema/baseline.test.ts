import { describe, expect, it } from "vitest";
import { BaselineSchema } from "@/schemas/baseline";
import { BASELINE_IDS } from "@/schemas/enums";
import { makeBaseline, makeBaselineVoid, makeVoid, omit } from "../support/factories";
import { rulesOf } from "../support/rules";

describe("BaselineSchema", () => {
  it.each(BASELINE_IDS)("accepts a complete %s baseline", (id) => {
    expect(BaselineSchema.safeParse(makeBaseline(id)).success).toBe(true);
  });

  it("rejects a schemaVersion other than 1 (V2)", () => {
    expect(rulesOf(BaselineSchema.safeParse({ ...makeBaseline(), schemaVersion: 2 }))).toContain("V2");
  });

  it("rejects duplicate void ids (V7)", () => {
    const base = makeBaseline();
    const first = base.voids[0];
    if (first === undefined) throw new Error("fixture baseline has no voids");
    const duplicate = { ...base, voids: [...base.voids, first] };
    expect(rulesOf(BaselineSchema.safeParse(duplicate))).toContain("V7");
  });

  describe("V8", () => {
    it("rejects a void that is not general_anatomy", () => {
      const base = makeBaseline();
      const entry = makeVoid({ id: "oem-entry", zone: "dash_console" });
      expect(rulesOf(BaselineSchema.safeParse({ ...base, voids: [...base.voids, entry] }))).toContain("V8");
    });

    it("rejects a zone with no voids", () => {
      const base = makeBaseline();
      const voids = base.voids
        .filter((entry) => entry.zone !== "dash_console")
        .concat(makeBaselineVoid("cabin_seats_floor", { id: "extra-cabin" }));
      expect(rulesOf(BaselineSchema.safeParse({ ...base, voids }))).toContain("V8");
    });

    it("accepts an ev_hybrid overlay that covers only some zones", () => {
      const overlay = makeBaseline("ev_hybrid");
      const voids = overlay.voids.filter((entry) => entry.zone !== "dash_console");
      expect(BaselineSchema.safeParse({ ...overlay, voids }).success).toBe(true);
    });

    it("rejects an ev_hybrid overlay with no voids", () => {
      expect(rulesOf(BaselineSchema.safeParse(makeBaseline("ev_hybrid", { voids: [] })))).toContain("V8");
    });

    it("rejects an overlay on a body baseline", () => {
      expect(rulesOf(BaselineSchema.safeParse(makeBaseline("sedan", { overlay: "high_voltage" })))).toContain("V8");
    });

    it("rejects ev_hybrid without the high_voltage overlay", () => {
      const withoutOverlay = omit(makeBaseline("ev_hybrid"), "overlay");
      expect(rulesOf(BaselineSchema.safeParse(withoutOverlay))).toContain("V8");
    });

    it("rejects a body baseline whose silhouette differs from its id", () => {
      expect(rulesOf(BaselineSchema.safeParse(makeBaseline("suv", { silhouette: "sedan" })))).toContain("V8");
    });

    it("rejects a zones map that is missing a zone", () => {
      const base = makeBaseline();
      const zones = omit(base.zones, "dash_console");
      const result = BaselineSchema.safeParse({ ...base, zones });
      expect(result.error?.issues.map((issue) => issue.path.join("."))).toEqual(["zones.dash_console"]);
    });
  });
});
