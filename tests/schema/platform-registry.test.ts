import { describe, expect, it } from "vitest";
import { PlatformSchema } from "@/schemas/platform";
import { RegistrySchema } from "@/schemas/registry";
import { generalSource, makePlatform, makeRegistry, makeVoid } from "../support/factories";
import { rulesOf } from "../support/rules";

describe("PlatformSchema", () => {
  it("accepts a valid platform", () => {
    expect(PlatformSchema.safeParse(makePlatform()).success).toBe(true);
  });

  it("rejects general_anatomy voids (V9)", () => {
    const entry = makeVoid({ verificationLevel: "general_anatomy", source: generalSource() });
    expect(rulesOf(PlatformSchema.safeParse(makePlatform({ voids: [entry] })))).toContain("V9");
  });

  it("rejects duplicate void ids (V7)", () => {
    expect(rulesOf(PlatformSchema.safeParse(makePlatform({ voids: [makeVoid(), makeVoid()] })))).toContain("V7");
  });

  it("rejects duplicate body types (V7)", () => {
    expect(rulesOf(PlatformSchema.safeParse(makePlatform({ bodyTypes: ["suv", "suv"] })))).toContain("V7");
  });

  it("rejects a platform without voids", () => {
    expect(PlatformSchema.safeParse(makePlatform({ voids: [] })).success).toBe(false);
  });
});

describe("RegistrySchema", () => {
  it("accepts a valid registry", () => {
    expect(RegistrySchema.safeParse(makeRegistry()).success).toBe(true);
  });

  it("rejects unknown keys on a model (V1)", () => {
    const registry = makeRegistry();
    const make = registry.makes[0];
    const model = make?.models[0];
    const broken = { ...registry, makes: [{ ...make, models: [{ ...model, years: [2019] }] }] };
    expect(rulesOf(RegistrySchema.safeParse(broken))).toContain("V1");
  });

  it("rejects an empty make list", () => {
    expect(RegistrySchema.safeParse(makeRegistry({ makes: [] })).success).toBe(false);
  });
});
