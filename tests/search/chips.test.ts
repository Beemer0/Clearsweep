import { describe, expect, it } from "vitest";
import { getCatalog } from "@/lib/catalog";
import { cardChips } from "@/lib/chips";
import type { ResolvedVoid } from "@/lib/resolve";
import type { VoidOrigin } from "@/lib/labels";
import type { Powertrain } from "@/schemas/enums";
import { makeVoid } from "../support/factories";

const card = (overrides: Parameters<typeof makeVoid>[0], origin: VoidOrigin = "vehicle") => ({ ...makeVoid(overrides), origin, originName: "Example" }) as ResolvedVoid;
const ALL: readonly Powertrain[] = ["ICE", "Hybrid"];

describe("cardChips", () => {
  it("says which side and how it opens", () => {
    const entry = card({ zone: "dash_console", pin: { area: "instrument_panel", side: "passenger", label: "Glove box" }, accessLevel: "no_tools" });

    expect(cardChips(entry, ALL)).toEqual(["Passenger side", "Opens by hand"]);
  });

  it("says plainly when the source does not give a side, except where there is no side to give", () => {
    const pin = (area: "cargo_area" | "front_console", side: "not_stated" | "center") => ({ area, side, label: "Bin" });

    expect(cardChips(card({ pin: pin("cargo_area", "not_stated") }), ALL)[0]).toBe("Side not stated");
    expect(cardChips(card({ zone: "dash_console", pin: pin("front_console", "not_stated") }), ALL)).toEqual(["Opens by hand"]);
    expect(cardChips(card({ zone: "dash_console", pin: pin("front_console", "center") }), ALL)).toEqual(["Opens by hand"]);
    expect(cardChips(card({ pin: pin("cargo_area", "not_stated") }, "baseline"), [])).toEqual(["Opens by hand"]);
    expect(cardChips(card({ pin: pin("cargo_area", "center") }, "baseline"), [])).toEqual(["Opens by hand"]);
  });

  it("names the versions a spot is on, only when the vehicle has others", () => {
    const hybrid = card({ appliesTo: { powertrains: ["Hybrid"] } });

    expect(cardChips(hybrid, ALL)).toContain("Hybrid only");
    expect(cardChips(hybrid, ["Hybrid"])).not.toContain("Hybrid only");
    expect(cardChips(card({ appliesTo: { powertrains: ["ICE", "Hybrid"] } }), ["ICE", "Hybrid", "EV"])).toContain("Gas or hybrid only");
  });

  it.each([
    [{ years: { start: 2022, end: 2024 } }, "2022–2024"],
    [{ years: { start: 2024, end: 2024 } }, "2024"],
    [{ trimNote: "If equipped (front bench seat)" }, "If equipped"],
    [{ trimNote: "Pinnacle" }, "Pinnacle"],
    [{ trimNote: "Storage system varies by wheelbase and equipment" }, "Varies by version"],
  ])("%j → %s", (appliesTo, chip) => {
    expect(cardChips(card({ appliesTo }), ALL)).toContain(chip);
  });

  it("stays short on every page the site has", () => {
    const cards = getCatalog().profiles.flatMap(({ profile, modelVoids }) => modelVoids.map((entry) => cardChips(entry, profile.powertrains)));

    for (const chips of cards) {
      expect(chips.length).toBeLessThanOrEqual(5);
      expect(new Set(chips).size).toBe(chips.length);
      for (const chip of chips) expect(chip.length).toBeLessThanOrEqual(28);
    }
  });
});
