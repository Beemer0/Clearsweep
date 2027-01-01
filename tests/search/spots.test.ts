import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { getCatalog } from "@/lib/catalog";
import type { ResolvedVoid } from "@/lib/resolve";
import { LABEL_ROWS, LABEL_STEP, MAX_NAMES_PER_SIDE, MAX_SPOTS, layOutSpots, type Spot } from "@/lib/spots";
import { BODY_SPECS, CENTER_X, rearWheelY, seatRows, type Rect } from "@/lib/vehicle-bodies";
import { BODY_TYPES, PIN_AREAS, PIN_AREA_ZONES, PIN_SIDES, hasPinSide, type PinArea, type PinSide } from "@/schemas/enums";
import { makeVoid } from "../support/factories";

const entry = (id: string, area: PinArea, side: PinSide = "not_stated", otherArea?: PinArea): ResolvedVoid =>
  ({
    ...makeVoid({ id, title: id, zone: PIN_AREA_ZONES[area], pin: { area, side, label: id, ...(otherArea === undefined ? {} : { otherArea }) } }),
    origin: "vehicle",
    originName: "Example",
  }) as ResolvedVoid;

/** One spot in each area in turn, then around again. */
const inTurn = (count: number) =>
  Array.from({ length: count }, (_, index) => entry(`bin-${String(index).padStart(2, "0")}`, PIN_AREAS[index % PIN_AREAS.length] ?? "cargo_area"));

const middle = ({ boxes: [box] }: Spot) => (box === undefined ? NaN : box.x + box.w / 2);

function only(spots: readonly Spot[]): Spot {
  const [first] = spots;
  if (first === undefined || spots.length !== 1) throw new Error(`expected one spot, got ${spots.length}`);
  return first;
}

describe("layOutSpots", () => {
  it("numbers the spots from the nose to the tail, whatever order they come in", () => {
    const { spots } = layOutSpots([entry("spare", "under_rear"), entry("rear-seat", "rear_seat", "center"), entry("frunk", "engine_bay", "center"), entry("glove", "instrument_panel", "passenger")], "pickup");

    expect(spots.map(({ number, entry: { id } }) => [number, id])).toEqual([[1, "frunk"], [2, "glove"], [3, "rear-seat"], [4, "spare"]]);
  });

  it("draws the driver side left of the centerline and names it at left, and the passenger side at right", () => {
    const { spots } = layOutSpots([entry("driver", "rear_seat", "driver"), entry("passenger", "rear_seat", "passenger")], "sedan");
    const [driver, passenger] = ["driver", "passenger"].map((id) => spots.find((spot) => spot.entry.id === id));

    expect(driver && middle(driver)).toBeLessThan(CENTER_X);
    expect(driver?.labelSide).toBe("left");
    expect(passenger && middle(passenger)).toBeGreaterThan(CENTER_X);
    expect(passenger?.labelSide).toBe("right");
  });

  it("never guesses a side: an unstated one is marked and spans the width", () => {
    const spot = only(layOutSpots([entry("bin", "rear_seat", "not_stated")], "sedan").spots);

    expect(spot.sideStated).toBe(false);
    expect(middle(spot)).toBeCloseTo(CENTER_X, 0);
    expect(only(layOutSpots([entry("bin", "rear_seat", "driver")], "sedan").spots).sideStated).toBe(true);
  });

  it.each(["under_front", "under_rear", "tailgate", "bumpers"] as const)("draws a spot in %s on its stated side, and in the middle without one", (area) => {
    const drawn = (side: PinSide) => only(layOutSpots([entry("valve", area, side)], "sedan").spots);

    expect(middle(drawn("not_stated"))).toBeCloseTo(CENTER_X, 0);
    expect(middle(drawn("center"))).toBeCloseTo(CENTER_X, 0);
    for (const { x, w } of drawn("driver").boxes) expect(x + w).toBeLessThanOrEqual(CENTER_X);
    for (const { x } of drawn("passenger").boxes) expect(x).toBeGreaterThanOrEqual(CENTER_X);
    expect(drawn("both").boxes).toHaveLength(2 * drawn("center").boxes.length);
  });

  it("draws one shape per side when the source names both, and one at each place a card covers", () => {
    expect(only(layOutSpots([entry("bins", "cargo_area", "both")], "suv").spots).boxes).toHaveLength(2);
    expect(only(layOutSpots([entry("tow", "under_front", "not_stated", "under_rear")], "suv").spots).boxes).toHaveLength(2);
    expect(only(layOutSpots([entry("doors", "front_doors", "both", "rear_doors")], "suv").spots).boxes).toHaveLength(4);
  });

  it("gives spots that share a place their own part of it", () => {
    const { spots } = layOutSpots([entry("a", "cargo_area", "driver"), entry("b", "cargo_area", "driver"), entry("c", "cargo_area", "driver")], "minivan");
    const boxes = spots.flatMap((spot) => spot.boxes);

    expect(boxes).toHaveLength(3);
    for (const [index, a] of boxes.entries()) {
      for (const b of boxes.slice(index + 1)) {
        expect(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y).toBe(true);
      }
    }
  });

  it("puts names without a side on whichever side has fewer", () => {
    const { spots } = layOutSpots([entry("a", "engine_bay", "driver"), entry("b", "front_seats", "driver"), entry("c", "front_console", "center"), entry("d", "cargo_area")], "suv");

    expect(spots.map(({ entry: { id }, labelSide }) => `${id}:${labelSide}`)).toEqual(["a:left", "b:left", "c:right", "d:right"].sort());
  });

  it("refuses more spots than the drawing has room for", () => {
    expect(() => layOutSpots(inTurn(MAX_SPOTS + 1), "suv")).toThrow(String(MAX_SPOTS));
  });

  describe.each(BODY_TYPES)("on a %s", (bodyType) => {
    const { length, halfWidth } = BODY_SPECS[bodyType];

    it.each([1, 7, 13, MAX_SPOTS])("keeps the names of %i spots apart and beside the drawing", (count) => {
      const { spots, view } = layOutSpots(inTurn(count), bodyType);

      expect(spots).toHaveLength(count);
      for (const side of ["left", "right"] as const) {
        const rows = spots.filter(({ labelSide }) => labelSide === side).map(({ row }) => row).sort((a, b) => a - b);
        const unitsPerRow = view.h / LABEL_ROWS;
        expect(rows.every((row) => row >= 1 && row <= LABEL_ROWS)).toBe(true);
        for (const [index, row] of rows.entries()) {
          const next = rows[index + 1];
          if (next !== undefined) expect((next - row) * unitsPerRow).toBeGreaterThanOrEqual(LABEL_STEP - 0.01);
        }
        const [first, last] = [rows[0], rows.at(-1)];
        if (first !== undefined && last !== undefined) {
          expect((first - 0.5) * unitsPerRow).toBeGreaterThanOrEqual(LABEL_STEP / 2 - unitsPerRow);
          expect((LABEL_ROWS - last + 0.5) * unitsPerRow).toBeGreaterThanOrEqual(LABEL_STEP / 2 - unitsPerRow);
        }
      }
    });

    it("runs each line from its name's row to a point on its shape", () => {
      const { spots, view } = layOutSpots(inTurn(MAX_SPOTS), bodyType);

      for (const { boxes, line, row, labelSide } of spots) {
        const [start, , end] = line;
        expect(start.x).toBe(labelSide === "left" ? view.x : view.x + view.w);
        expect(start.y).toBeCloseTo(view.y + ((row - 0.5) / LABEL_ROWS) * view.h, 5);
        expect(boxes.some((box) => end.x >= box.x && end.x <= box.x + box.w && end.y >= box.y && end.y <= box.y + box.h)).toBe(true);
      }
    });

    it("draws every area and side on the vehicle", () => {
      for (const area of PIN_AREAS) {
        for (const side of PIN_SIDES.filter((value) => hasPinSide(area, value))) {
          const { boxes } = only(layOutSpots([entry(area, area, side)], bodyType).spots);
          expect(boxes.length, `${area} ${side}`).toBeGreaterThan(0);
          for (const box of boxes) {
            expect(box.w > 5 && box.h > 5, `${area} ${side}`).toBe(true);
            expect(box.x, `${area} ${side}`).toBeGreaterThanOrEqual(CENTER_X - halfWidth - 14);
            expect(box.x + box.w, `${area} ${side}`).toBeLessThanOrEqual(CENTER_X + halfWidth + 14);
            expect(box.y, `${area} ${side}`).toBeGreaterThanOrEqual(0);
            expect(box.y + box.h, `${area} ${side}`).toBeLessThanOrEqual(length);
          }
        }
      }
    });

    it("draws its seats and wheels inside the vehicle's length", () => {
      expect(rearWheelY(bodyType)).toBeLessThan(length);
      for (const { y, length: seat, seats } of seatRows(bodyType)) {
        expect(y + seat).toBeLessThan(length);
        for (const { x, w } of seats) expect(x >= CENTER_X - halfWidth && x + w <= CENTER_X + halfWidth).toBe(true);
      }
    });
  });

  it("splits a place between every spot drawn there: also a spot's second place, and one side of a pair", () => {
    const isApart = (a: Rect | undefined, b: Rect | undefined) =>
      a !== undefined && b !== undefined && (a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y);
    const boxesOf = (voids: readonly ResolvedVoid[]) => {
      const { spots } = layOutSpots(voids, "suv");
      return (id: string) => spots.find((spot) => spot.entry.id === id)?.boxes ?? [];
    };

    const inDash = boxesOf([entry("glove", "instrument_panel"), entry("trays", "instrument_panel", "not_stated", "front_console"), entry("console", "front_console", "center")]);
    expect(isApart(inDash("trays")[0], inDash("glove")[0])).toBe(true);
    expect(isApart(inDash("trays")[1], inDash("console")[0])).toBe(true);
    // Front to back, each over the full width: side by side would suggest a side.
    expect(inDash("trays")[0]?.x).toBe(inDash("glove")[0]?.x);
    expect(inDash("trays")[0]?.w).toBe(inDash("glove")[0]?.w);

    const inDoors = boxesOf([entry("pockets", "front_doors", "both"), entry("step", "front_doors", "passenger")]);
    expect(isApart(inDoors("pockets")[1], inDoors("step")[0])).toBe(true);
    expect(inDoors("pockets")[0]?.h).toBeGreaterThan(inDoors("pockets")[1]?.h ?? Infinity);
  });

  it("dashes an unstated side on a vehicle, never on a guide", () => {
    const bin = entry("bin", "rear_seat", "not_stated");

    expect(only(layOutSpots([bin], "sedan").spots).sideStated).toBe(false);
    expect(only(layOutSpots([{ ...bin, origin: "baseline" }], "sedan").spots).sideStated).toBe(true);
  });

  it("refuses more spots than a place or a side has room for", () => {
    const many = (count: number, area: PinArea, side: PinSide) => Array.from({ length: count }, (_, index) => entry(`spot-${index}`, area, side));

    expect(() => layOutSpots(many(6, "pillars", "driver"), "suv")).toThrow(/do not fit in one place/);
    expect(() => layOutSpots(PIN_AREAS.filter((area) => hasPinSide(area, "driver")).slice(0, 11).map((area) => entry(area, area, "driver")), "suv")).toThrow(/room for 10 names/);
  });

  it("keeps the names 44 px apart at the drawing's least height on a wider screen", () => {
    const css = readFileSync("src/app/drawing.css", "utf8");
    const leastHeight = Number(/--stage-height: clamp\((\d+)rem/.exec(css)?.[1]) * 16;
    const { view } = layOutSpots(PIN_AREAS.filter((area) => hasPinSide(area, "driver")).slice(0, MAX_NAMES_PER_SIDE).map((area) => entry(area, area, "driver")), "sedan");

    expect((LABEL_STEP / view.h) * leastHeight).toBeGreaterThanOrEqual(44);
  });

  it("lays out every page the site has: names apart and front to rear, no mark hidden under another", () => {
    const { profiles, baselines } = getCatalog();
    const pages = [
      ...profiles.map(({ profile, modelVoids }) => ({ id: profile.id, voids: modelVoids, bodyType: profile.bodyType })),
      ...baselines.map(({ baseline, voids }) => ({ id: baseline.id, voids, bodyType: baseline.silhouette })),
    ];

    for (const { id, voids, bodyType } of pages) {
      const { spots, view } = layOutSpots(voids, bodyType);
      expect(spots, id).toHaveLength(voids.length);
      for (const side of ["left", "right"] as const) {
        const rows = spots.filter(({ labelSide }) => labelSide === side).map(({ row }) => row);
        for (const [index, row] of rows.slice(1).entries()) expect((row - (rows[index] ?? 0)) * (view.h / LABEL_ROWS), `${id} ${side}`).toBeGreaterThanOrEqual(LABEL_STEP - 1e-6);
      }
      const drawn = spots.map(({ entry: { id: spot }, boxes }) => `${spot}|${JSON.stringify(boxes)}`);
      const boxes = spots.flatMap((spot) => spot.boxes.map((box) => JSON.stringify(box)));
      expect(new Set(boxes).size, `${id}: ${drawn.join("\n")}`).toBe(boxes.length);
    }
  });
});
