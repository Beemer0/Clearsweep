import { describe, expect, it } from "vitest";
import { DIAGRAM_HEIGHT, DIAGRAM_WIDTH, DRAW_ORDER, diagramLayout } from "@/lib/diagram";
import { DEFAULT_FILTERS, countByZone, matchesFilters, topHazardByZone } from "@/lib/filters";
import type { ResolvedVoid } from "@/lib/resolve";
import { BODY_TYPES, ZONE_IDS } from "@/schemas/enums";
import { makeVoid } from "../support/factories";

describe("diagramLayout", () => {
  it.each(BODY_TYPES)("gives %s exactly one clickable group per zone, inside the view box", (bodyType) => {
    const layout = diagramLayout(bodyType);

    expect(Object.keys(layout.zones).sort()).toEqual([...ZONE_IDS].sort());
    for (const zone of ZONE_IDS) {
      const rects = layout.zones[zone];
      expect(rects.length).toBeGreaterThan(0);
      for (const rect of rects) {
        expect(rect.w).toBeGreaterThan(0);
        expect(rect.h).toBeGreaterThan(0);
        expect(rect.x).toBeGreaterThanOrEqual(0);
        expect(rect.y).toBeGreaterThanOrEqual(0);
        expect(rect.x + rect.w).toBeLessThanOrEqual(DIAGRAM_WIDTH);
        expect(rect.y + rect.h).toBeLessThanOrEqual(DIAGRAM_HEIGHT);
      }
    }
  });

  it.each(BODY_TYPES)("keeps the main %s regions large enough to tap", (bodyType) => {
    const { zones } = diagramLayout(bodyType);
    for (const zone of ["engine_bay_firewall", "cabin_seats_floor", "cargo_trunk_quarters"] as const) {
      const main = zones[zone][0];
      expect(Math.min(main?.w ?? 0, main?.h ?? 0)).toBeGreaterThanOrEqual(60);
    }
  });

  it("adds the high-voltage band only for the overlay", () => {
    expect(diagramLayout("sedan").highVoltage).toBeNull();
    expect(diagramLayout("sedan", true).highVoltage).not.toBeNull();
  });

  it.each(BODY_TYPES)("places a %s label for every zone inside the view box", (bodyType) => {
    const { labels } = diagramLayout(bodyType);

    expect(Object.keys(labels).sort()).toEqual([...ZONE_IDS].sort());
    for (const zone of ZONE_IDS) {
      const { x, y } = labels[zone];
      expect(x).toBeGreaterThan(0);
      expect(x).toBeLessThan(DIAGRAM_WIDTH);
      expect(y).toBeGreaterThan(20);
      expect(y).toBeLessThan(DIAGRAM_HEIGHT);
    }
  });

  it("draws every zone once", () => {
    expect([...DRAW_ORDER].sort()).toEqual([...ZONE_IDS].sort());
  });
});

const resolved = (overrides: Parameters<typeof makeVoid>[0], origin: ResolvedVoid["origin"] = "vehicle"): ResolvedVoid => ({
  ...makeVoid(overrides),
  origin,
  originName: "x",
}) as ResolvedVoid;

describe("filters", () => {
  const voids: ResolvedVoid[] = [
    resolved({ id: "a", zone: "dash_console", category: "oem_storage", accessLevel: "no_tools", safetyHazards: ["none_noted"] }),
    resolved({ id: "b", zone: "dash_console", category: "oem_cavity", accessLevel: "trim_removal", safetyHazards: ["srs_airbag_wiring"] }),
    resolved({ id: "c", zone: "cargo_trunk_quarters", category: "common_inspection_area", accessLevel: "visual_only", safetyHazards: ["blind_reach_sharps"] }, "baseline"),
    resolved({ id: "d", zone: "cargo_trunk_quarters", category: "oem_storage", accessLevel: "no_tools", safetyHazards: ["none_noted"], appliesTo: { powertrains: ["Hybrid"] } }),
  ];
  const visible = (filters: Partial<typeof DEFAULT_FILTERS>) =>
    voids.filter((entry) => matchesFilters(entry, { ...DEFAULT_FILTERS, ...filters })).map((entry) => entry.id);

  it.each([
    [{}, ["a", "b", "c", "d"]],
    [{ zone: "dash_console" as const }, ["a", "b"]],
    [{ category: "oem_storage" as const }, ["a", "d"]],
    [{ noToolsOnly: true }, ["a", "c", "d"]],
    [{ safetyOnly: true }, ["b", "c"]],
    [{ showBaseline: false }, ["a", "b", "d"]],
    [{ powertrain: "ICE" as const }, ["a", "b", "c"]],
    [{ powertrain: "Hybrid" as const }, ["a", "b", "c", "d"]],
  ])("%j shows %j", (filters, expected) => {
    expect(visible(filters)).toEqual(expected);
  });

  it("finds each zone's most severe hazard among the cards the filters show", () => {
    const top = topHazardByZone(voids, DEFAULT_FILTERS);

    expect(top.dash_console).toBe("srs_airbag_wiring");
    expect(top.cargo_trunk_quarters).toBe("blind_reach_sharps");
    expect(top.engine_bay_firewall).toBeNull();
    expect(topHazardByZone(voids, { ...DEFAULT_FILTERS, showBaseline: false }).cargo_trunk_quarters).toBe("none_noted");
  });

  it("counts cards per zone under every filter except the zone", () => {
    const counts = countByZone(voids, { ...DEFAULT_FILTERS, zone: "dash_console", safetyOnly: true });

    expect(counts.dash_console).toBe(1);
    expect(counts.cargo_trunk_quarters).toBe(1);
    expect(counts.engine_bay_firewall).toBe(0);
  });
});
