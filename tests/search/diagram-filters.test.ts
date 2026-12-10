import { describe, expect, it } from "vitest";
import {
  BADGE_RADIUS,
  DIAGRAM_HEIGHT,
  DIAGRAM_WIDTH,
  DRAW_ORDER,
  HV_LABEL_FONT_SIZE,
  LABEL_FONT_SIZE,
  MARKER_OFFSET,
  MARKER_SIZE,
  diagramLayout,
  type LabelPlacement,
  type Point,
} from "@/lib/diagram";
import { DEFAULT_FILTERS, activeFilterCount, countByZone, inspectionStatus, matchesFilters, topHazardByZone } from "@/lib/filters";
import { ZONE_DIAGRAM_LABELS } from "@/lib/labels";
import type { ResolvedVoid } from "@/lib/resolve";
import { BODY_TYPES, ZONE_IDS } from "@/schemas/enums";
import { makeVoid } from "../support/factories";

interface Box {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

/**
 * Generous box for bold schematic text: no glyph is wider than 0.8 em, and the height is the
 * font's whole line box (ascent to descent, as a browser's getBBox measures it), not just capitals.
 */
const TEXT_WIDTH_EM = 0.8;
const TEXT_HEIGHT_EM = 1.35;

function textBox(place: LabelPlacement, text: string, fontSize = LABEL_FONT_SIZE): Box {
  const width = text.length * fontSize * TEXT_WIDTH_EM;
  const half = (fontSize * TEXT_HEIGHT_EM) / 2;
  const left = place.anchor === "end" ? place.x - width : place.x - width / 2;
  return { left, right: left + width, top: place.y - half, bottom: place.y + half };
}

const markerBox = (badge: Point): Box => ({
  left: badge.x + MARKER_OFFSET.x,
  right: badge.x + MARKER_OFFSET.x + MARKER_SIZE,
  top: badge.y + MARKER_OFFSET.y,
  bottom: badge.y + MARKER_OFFSET.y + MARKER_SIZE,
});

/** A zone's outline takes clicks too: half its widest stroke (8, when selected) reaches past its shape. */
const STROKE_REACH = 4;

const overlaps = (a: Box, b: Box) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

function touchesCircle(box: Box, center: Point, radius: number): boolean {
  const dx = center.x - Math.min(Math.max(center.x, box.left), box.right);
  const dy = center.y - Math.min(Math.max(center.y, box.top), box.bottom);
  return dx * dx + dy * dy < radius * radius;
}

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
    expect(diagramLayout("sedan", true).highVoltage?.band).toBeDefined();
  });

  it.each(BODY_TYPES)("puts the %s HV label inside its band, clear of every badge, zone label and hazard marker", (bodyType) => {
    const layout = diagramLayout(bodyType, true);
    if (layout.highVoltage === null) throw new Error("expected a high-voltage band");
    const { band, label } = layout.highVoltage;
    const hv = textBox(label, "HV", HV_LABEL_FONT_SIZE);

    expect(hv.left).toBeGreaterThanOrEqual(band.x);
    expect(hv.right).toBeLessThanOrEqual(band.x + band.w);
    expect(hv.top).toBeGreaterThanOrEqual(band.y);
    expect(hv.bottom).toBeLessThanOrEqual(band.y + band.h);
    for (const zone of ZONE_IDS) {
      const badge = layout.badges[zone];
      expect(touchesCircle(hv, badge, BADGE_RADIUS), `${zone} badge`).toBe(false);
      expect(overlaps(hv, markerBox(badge)), `${zone} hazard marker`).toBe(false);
      expect(overlaps(hv, textBox(layout.labels[zone], ZONE_DIAGRAM_LABELS[zone])), `${zone} label`).toBe(false);
    }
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

  it.each(BODY_TYPES)("lets a click anywhere on a %s badge select its zone: no zone drawn later covers it", (bodyType) => {
    const layout = diagramLayout(bodyType);

    DRAW_ORDER.forEach((zone, index) => {
      for (const later of DRAW_ORDER.slice(index + 1)) {
        for (const rect of layout.zones[later]) {
          const reach: Box = {
            left: rect.x - STROKE_REACH,
            top: rect.y - STROKE_REACH,
            right: rect.x + rect.w + STROKE_REACH,
            bottom: rect.y + rect.h + STROKE_REACH,
          };
          expect(touchesCircle(reach, layout.badges[zone], BADGE_RADIUS), `${later} over the ${zone} badge`).toBe(false);
        }
      }
    });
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

describe("activeFilterCount", () => {
  it("is zero for the defaults", () => {
    expect(activeFilterCount(DEFAULT_FILTERS)).toBe(0);
  });

  it("counts each filter that differs from its default, hiding baseline areas included", () => {
    expect(activeFilterCount({ ...DEFAULT_FILTERS, zone: "dash_console", safetyOnly: true })).toBe(2);
    expect(
      activeFilterCount({ zone: "dash_console", category: "oem_storage", noToolsOnly: true, safetyOnly: true, showBaseline: false, powertrain: "EV", query: "jack" }),
    ).toBe(7);
  });
});

describe("inspectionStatus", () => {
  const voids: ResolvedVoid[] = [
    resolved({ id: "a", zone: "dash_console", safetyHazards: ["none_noted"] }),
    resolved({ id: "b", zone: "dash_console", safetyHazards: ["none_noted"] }, "platform"),
    resolved({ id: "c", zone: "cargo_trunk_quarters", safetyHazards: ["blind_reach_sharps"] }, "baseline"),
  ];

  it("splits a vehicle page's visible areas into model-specific and baseline", () => {
    expect(inspectionStatus(voids, DEFAULT_FILTERS, true)).toBe("Showing 3 of 3 inspection areas (2 model-specific · 1 baseline).");
  });

  it("follows the filters", () => {
    expect(inspectionStatus(voids, { ...DEFAULT_FILTERS, zone: "cargo_trunk_quarters" }, true)).toBe(
      "Showing 1 of 3 inspection areas (0 model-specific · 1 baseline).",
    );
    expect(inspectionStatus(voids, { ...DEFAULT_FILTERS, showBaseline: false }, true)).toBe(
      "Showing 2 of 3 inspection areas (2 model-specific · 0 baseline).",
    );
  });

  it("keeps the plain count on guide pages, where every area is general anatomy", () => {
    expect(inspectionStatus(voids, DEFAULT_FILTERS, false)).toBe("Showing 3 of 3 inspection areas.");
  });
});

describe("keyword filter (Find on this page)", () => {
  const card = (id: string, overrides: Parameters<typeof makeVoid>[0]) => resolved({ id, ...overrides });
  const voids: ResolvedVoid[] = [
    card("title-hit", { title: "Spare wheel well", summary: "Below the cargo floor." }),
    card("summary-hit", { title: "Side bin", summary: "Holds the JACK and its handle." }),
    card("location-hit", { title: "Bin", locationPath: ["Cargo area", "Console extension"] }),
    card("step-hit", { title: "Panel", inspectionSteps: ["Check behind the battery cover."] }),
    card("normal-hit", { title: "Tray", normalIndicators: ["Factory foam insert"] }),
    card("anomaly-hit", { title: "Pocket", anomalyIndicators: ["Fresh adhesive residue"] }),
    card("note-hit", { title: "Well", safetyHazards: ["hot_components"], safetyNote: "Exhaust heat shield nearby." }),
  ];
  const shown = (query: string) => voids.filter((entry) => matchesFilters(entry, { ...DEFAULT_FILTERS, query })).map((entry) => entry.id);

  it("defaults to no query", () => {
    expect(DEFAULT_FILTERS.query).toBe("");
  });

  it.each([
    ["spare", ["title-hit"]],
    ["jack", ["summary-hit"]],
    ["console extension", ["location-hit"]],
    ["battery", ["step-hit"]],
    ["foam", ["normal-hit"]],
    ["adhesive", ["anomaly-hit"]],
    ["heat shield", ["note-hit"]],
  ])("finds %j in one field of one card", (query, expected) => {
    expect(shown(query)).toEqual(expected);
  });

  it("ignores case and needs every term, in any field and order", () => {
    expect(shown("WHEEL spare")).toEqual(["title-hit"]);
    expect(shown("spare cargo")).toEqual(["title-hit"]);
    expect(shown("spare battery")).toEqual([]);
  });

  it("matches everything when the query is blank or only spaces", () => {
    expect(shown("")).toHaveLength(voids.length);
    expect(shown("   ")).toHaveLength(voids.length);
  });

  it("narrows the zone counts too", () => {
    expect(countByZone(voids, { ...DEFAULT_FILTERS, query: "jack" }).cargo_trunk_quarters).toBe(1);
  });

  it("counts as an active filter only when it has a non-space character", () => {
    expect(activeFilterCount({ ...DEFAULT_FILTERS, query: "jack" })).toBe(1);
    expect(activeFilterCount({ ...DEFAULT_FILTERS, query: "  " })).toBe(0);
  });
});
