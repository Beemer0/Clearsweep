import { describe, expect, it } from "vitest";
import { recallTargets, type RecallProfile } from "@/lib/recalls/targets";

const REGISTRY = {
  makes: [
    { id: "example-make", name: "Example Make", models: [{ id: "example-model", name: "Example Model" }, { id: "example-van", name: "Example Van" }] },
    { id: "other-make", name: "Other Make", models: [{ id: "example-model", name: "Example Model" }] },
  ],
};
const profile = (overrides: Partial<RecallProfile> = {}): RecallProfile => ({
  id: "example-make/example-model/2019-2021-gen1",
  make: "example-make",
  model: "example-model",
  generation: { yearStart: 2019, yearEnd: 2021 },
  powertrains: ["ICE"],
  ...overrides,
});
const targets = (profiles: readonly RecallProfile[], options = {}) => recallTargets(profiles, REGISTRY, { currentYear: 2026, ...options });

describe("recallTargets", () => {
  it("asks for each model year of a profile under the registry's names", () => {
    expect(targets([profile()])).toEqual([
      { profileId: "example-make/example-model/2019-2021-gen1", make: "Example Make", models: ["Example Model"], years: [2019, 2020, 2021] },
    ]);
  });

  it("runs an open-ended profile to next year, and no closed one past it", () => {
    const open = profile({ generation: { yearStart: 2025, yearEnd: null } });
    const announced = profile({ generation: { yearStart: 2026, yearEnd: 2030 } });

    expect(targets([open, announced]).map(({ years }) => years)).toEqual([[2025, 2026, 2027], [2026, 2027]]);
  });

  it("leaves out a profile whose first model year is still to come", () => {
    expect(targets([profile({ generation: { yearStart: 2028, yearEnd: null } })])).toEqual([]);
  });

  it("asks for the hybrid names too: NHTSA files hybrids as models of their own", () => {
    const [target] = targets([profile({ powertrains: ["ICE", "Hybrid"] })]);

    expect(target?.models).toEqual(["Example Model", "Example Model Hybrid", "Example Model Plug-in Hybrid"]);
  });

  it("uses NHTSA's own names where they differ", () => {
    const registry = { makes: [{ id: "ford", name: "Ford", models: [{ id: "mustang-mach-e", name: "Mustang Mach-E" }] }] };
    const [target] = recallTargets([profile({ make: "ford", model: "mustang-mach-e", powertrains: ["EV"] })], registry, { currentYear: 2026 });

    expect(target?.models).toEqual(["MUSTANG MACH E"]);
  });

  it.each([
    ["jeep", "wrangler-jk", "Wrangler JK", "WRANGLER"],
    ["ram", "1500-classic", "1500 Classic", "1500"],
    ["acura", "mdx", "MDX", "MDX", "MDX TYPE S"],
    ["mitsubishi", "outlander", "Outlander", "OUTLANDER", "OUTLANDER PHEV"],
    ["chevrolet", "express", "Express", "EXPRESS", "EXPRESS 1500", "EXPRESS 2500", "EXPRESS 3500", "EXPRESS CUTAWAY VAN"],
    ["cadillac", "escalade", "Escalade", "ESCALADE", "ESCALADE ESV"],
    ["chevrolet", "silverado", "Silverado 1500", "SILVERADO 1500", "SILVERADO"],
    ["chevrolet", "suburban", "Suburban", "SUBURBAN", "SUBURBAN 1500"],
    ["dodge", "charger", "Charger", "CHARGER", "CHARGER POLICE"],
    ["ford", "explorer", "Explorer", "EXPLORER", "EXPLORER HYBRID", "EXPLORER PHEV"],
    ["ford", "focus", "Focus", "FOCUS", "FOCUS ELECTRIC"],
    ["ford", "fusion", "Fusion", "FUSION", "FUSION HYBRID", "FUSION ENERGI"],
    ["gmc", "sierra-1500", "Sierra 1500", "SIERRA 1500", "SIERRA"],
    ["honda", "civic", "Civic", "CIVIC", "CIVIC HYBRID", "CIVIC HATCHBACK"],
    ["hyundai", "elantra", "Elantra", "ELANTRA", "ELANTRA HYBRID", "ELANTRA HEV", "ELANTRA N"],
    ["hyundai", "kona", "Kona", "KONA", "KONA ELECTRIC"],
    ["lexus", "es", "ES", "ES", "ES350", "ES300H"],
    ["lexus", "nx", "NX", "NX", "NX250", "NX350", "NX350H", "NX450H+"],
    ["lexus", "rx", "RX", "RX", "RX350", "RX500H"],
    ["gmc", "savana", "Savana", "SAVANA", "SAVANA 1500", "SAVANA 2500", "SAVANA 3500", "SAVANA CUTAWAY VAN"],
  ])("asks for %s %s under NHTSA's names", (make, model, name, ...expected) => {
    const registry = { makes: [{ id: make, name: make, models: [{ id: model, name }] }] };
    const [target] = recallTargets([profile({ make, model })], registry, { currentYear: 2026 });

    expect(target?.models).toEqual(expected);
  });

  it("keeps only the make and model asked for", () => {
    const profiles = [profile({ id: "a" }), profile({ id: "b", model: "example-van" }), profile({ id: "c", make: "other-make" })];

    expect(targets(profiles, { make: "example-make" }).map(({ profileId }) => profileId)).toEqual(["a", "b"]);
    expect(targets(profiles, { model: "example-model" }).map(({ profileId }) => profileId)).toEqual(["a", "c"]);
    expect(targets(profiles, { make: "other-make", model: "example-van" })).toEqual([]);
  });

  it("stops on a profile the registry does not list", () => {
    expect(() => targets([profile({ model: "unlisted" })])).toThrow("example-make/unlisted");
  });
});
