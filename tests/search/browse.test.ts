import { describe, expect, it } from "vitest";
import { choiceFromHash, choiceHash, isInChoice, isSameChoice, makesOf, type BrowseData, type BrowseVehicle, type Choice } from "@/lib/browse";
import { BASELINE_IDS } from "@/schemas/enums";

const vehicle = (overrides: Partial<BrowseVehicle>): BrowseVehicle => ({
  id: "example-make/example-model/2019-present-gen1",
  make: "Example Make",
  model: "Example Model",
  years: "2019–now",
  bodyType: "suv",
  isElectrified: false,
  ...overrides,
});

const data: BrowseData = {
  vehicles: [vehicle({ make: "Example Two" }), vehicle({ make: "Example One" }), vehicle({ make: "Example Two" })],
  unlisted: [
    { make: "Example Two", model: "Example Coupe", bodyType: "sedan" },
    { make: "Example Zero", model: "Example Van", bodyType: "cargo_van" },
  ],
};

describe("browse choices", () => {
  it("lists each make once, those with pages apart from those without", () => {
    expect(makesOf(data)).toEqual({ withPages: ["Example One", "Example Two"], others: ["Example Zero"] });
  });

  it("puts every choice in the address and reads it back", () => {
    const makes = ["Example One", "Example-Benz"];
    const choices: Choice[] = [...BASELINE_IDS.map((body) => ({ kind: "body", body }) as const), ...makes.map((make) => ({ kind: "make", make }) as const)];

    expect(new Set(choices.map(choiceHash)).size).toBe(choices.length);
    for (const choice of choices) expect(choiceFromHash(choiceHash(choice), makes)).toEqual(choice);
    expect(choiceHash({ kind: "make", make: "Example-Benz" })).toBe("#make-example-benz");
  });

  it.each(["", "#", "#nothing", "#make-unknown"])("ignores %j", (hash) => {
    expect(choiceFromHash(hash, ["Example One"])).toBeNull();
  });

  it("matches by body type, by make, and any body type for hybrids and EVs", () => {
    const hybrid = vehicle({ bodyType: "pickup", isElectrified: true });

    expect(isInChoice(hybrid, { kind: "body", body: "pickup" })).toBe(true);
    expect(isInChoice(hybrid, { kind: "body", body: "suv" })).toBe(false);
    expect(isInChoice(hybrid, { kind: "body", body: "ev_hybrid" })).toBe(true);
    expect(isInChoice(vehicle({}), { kind: "body", body: "ev_hybrid" })).toBe(false);
    expect(isInChoice(hybrid, { kind: "make", make: "Example Make" })).toBe(true);
  });

  it("knows the same choice again", () => {
    expect(isSameChoice({ kind: "body", body: "suv" }, { kind: "body", body: "suv" })).toBe(true);
    expect(isSameChoice({ kind: "body", body: "suv" }, { kind: "make", make: "Example One" })).toBe(false);
    expect(isSameChoice(null, null)).toBe(false);
  });
});
