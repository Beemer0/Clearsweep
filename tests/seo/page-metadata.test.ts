import { describe, expect, it } from "vitest";
import { baselineDescription, modelSpecificCount, pageMetadata, vehicleDescription } from "@/lib/page-metadata";

const origins = (...list: Array<"vehicle" | "platform" | "baseline">) => list.map((origin) => ({ origin }));

describe("modelSpecificCount", () => {
  it("counts vehicle and platform voids, never guide cards", () => {
    expect(modelSpecificCount(origins("vehicle", "platform", "platform", "baseline", "baseline"))).toBe(3);
    expect(modelSpecificCount(origins("baseline"))).toBe(0);
  });
});

describe("vehicleDescription", () => {
  it("names the vehicle, its years, body type, powertrains and verified area count", () => {
    const text = vehicleDescription({
      name: "Example Make Example Model",
      yearStart: 2020,
      yearEnd: null,
      bodyType: "pickup",
      powertrains: ["ICE", "Hybrid"],
      voids: origins("vehicle", "vehicle", "platform", "baseline"),
    });

    expect(text).toBe(
      "Example Make Example Model 2020–present: Pickup Truck, ICE / Hybrid. 3 verified model-specific inspection areas with cited sources, shown with the matching body-type guide. Safety hazards are listed first on every card.",
    );
  });

  it("uses the singular for one area and closes the year range", () => {
    const text = vehicleDescription({
      name: "Example Make Example Model",
      yearStart: 2015,
      yearEnd: 2019,
      bodyType: "sedan",
      powertrains: ["EV"],
      voids: origins("vehicle"),
    });

    expect(text).toContain("Example Make Example Model 2015–2019: Sedan, EV. 1 verified model-specific inspection area with cited sources");
  });
});

describe("baselineDescription", () => {
  it("describes a body-type guide as general anatomy with its area count", () => {
    expect(baselineDescription({ name: "Example Body", isOverlay: false, voidCount: 12 })).toBe(
      "Example Body guide: 12 general-anatomy inspection areas across six zones, with safety hazards listed first. Not specific to any model.",
    );
  });

  it("calls the overlay a high-voltage overlay guide", () => {
    expect(baselineDescription({ name: "EV / Hybrid", isOverlay: true, voidCount: 1 })).toBe(
      "EV / Hybrid high-voltage overlay guide: 1 general-anatomy inspection area across six zones, with safety hazards listed first. Not specific to any model.",
    );
  });
});

describe("pageMetadata", () => {
  it("sets the title, description and a website Open Graph card naming the site", () => {
    expect(pageMetadata("Example Make Example Model 2020–present", "A description.")).toEqual({
      title: "Example Make Example Model 2020–present",
      description: "A description.",
      openGraph: { title: "Example Make Example Model 2020–present · ClearSweep", description: "A description.", type: "website", siteName: "ClearSweep" },
    });
  });
});
