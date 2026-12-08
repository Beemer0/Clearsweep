import { describe, expect, it } from "vitest";
import { AliasTableSchema } from "@/schemas/aliases";
import { makeAliases } from "../support/factories";
import { rulesOf } from "../support/rules";

describe("AliasTableSchema", () => {
  it("accepts make, make+model and baseline targets", () => {
    expect(AliasTableSchema.safeParse(makeAliases()).success).toBe(true);
  });

  it.each([
    ["no target", { alias: "nothing" }],
    ["a make and a baseline", { alias: "both", make: "example-make", baseline: "pickup" as const }],
    ["a model without a make", { alias: "orphan", model: "example-model" }],
    ["a model and a baseline", { alias: "mixed", model: "example-model", baseline: "pickup" as const }],
  ])("rejects an entry with %s (V11)", (_label, entry) => {
    expect(rulesOf(AliasTableSchema.safeParse(makeAliases({ aliases: [entry] })))).toContain("V11");
  });

  it("rejects unknown keys (V1)", () => {
    const entry = { alias: "exmake", make: "example-make", note: "x" };
    expect(rulesOf(AliasTableSchema.safeParse(makeAliases({ aliases: [entry] })))).toContain("V1");
  });

  it("rejects an empty alias list", () => {
    expect(AliasTableSchema.safeParse(makeAliases({ aliases: [] })).success).toBe(false);
  });
});
