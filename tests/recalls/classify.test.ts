import { describe, expect, it } from "vitest";
import { recallHazards } from "@/lib/recalls/classify";

const recall = (text: Partial<{ component: string; summary: string; consequence: string }>) => ({ component: "", summary: "", consequence: "", ...text });

describe("recallHazards", () => {
  it.each([
    ["high_voltage", { component: "HYBRID PROPULSION SYSTEM:HIGH VOLTAGE BATTERY" }],
    ["high_voltage", { summary: "The high-voltage battery pack may short internally." }],
    ["fire", { consequence: "An engine compartment fire can increase the risk of injury." }],
    ["fire", { summary: "The module may overheat." }],
    ["fire", { summary: "The cells can enter thermal runaway." }],
    ["airbag_srs", { component: "AIR BAGS:FRONTAL:DRIVER SIDE:INFLATOR MODULE" }],
    ["airbag_srs", { summary: "The side curtain airbag may not deploy." }],
    ["airbag_srs", { summary: "The seat belt pretensioner may not work." }],
    ["fuel", { summary: "The fuel tank may crack." }],
    ["fuel", { summary: "The hose can separate and leak fuel." }],
    ["fuel", { consequence: "A fuel leak near an ignition source is dangerous." }],
    ["fuel", { summary: "The fuel injectors on 2.5L engines may crack and leak." }],
    ["fuel", { summary: "The fuel pipe may crack." }],
    ["fuel", { summary: "Gasoline may leak near the engine." }],
  ])("sorts a recall under %s", (hazard, text) => {
    expect(recallHazards(recall(text))).toContain(hazard);
  });

  it("lists every hazard that applies, the most severe first", () => {
    const text = { component: "FUEL SYSTEM", summary: "The air bag wiring may chafe on the fuel line.", consequence: "A high voltage fire." };

    expect(recallHazards(recall(text))).toEqual(["high_voltage", "fire", "airbag_srs", "fuel"]);
  });

  it.each([
    ["a camera", { component: "BACK OVER PREVENTION:DISPLAY FUNCTION", summary: "The rearview image may not display." }],
    ["an engine misfire", { summary: "The engine may misfire and stall." }],
    ["a fuel gauge", { summary: "The fuel gauge may read wrong." }],
    ["a fuel pump that stops", { component: "FUEL SYSTEM, GASOLINE:DELIVERY:FUEL PUMP", summary: "The fuel pump may fail and stall the engine." }],
    ["leaks of other kinds", { summary: "Brake fluid may leak. The fuel economy label is wrong." }],
    ["a 12-volt fault", { summary: "The low-voltage battery may drain." }],
  ])("leaves out %s", (_what, text) => {
    expect(recallHazards(recall(text))).toEqual([]);
  });
});
