import { describe, expect, it } from "vitest";
import { diagramLayout } from "@/lib/diagram";
import { cabinSeats, MAX_PINS, PIN_TARGET, pinnedViewBox, placePins } from "@/lib/pins";
import type { ResolvedVoid } from "@/lib/resolve";
import { BODY_TYPES, PIN_AREAS, PIN_AREA_ZONES, PIN_SIDES, ZONE_IDS, hasPinSide, type PinArea, type PinSide } from "@/schemas/enums";
import { makeVoid } from "../support/factories";

const pinned = (id: string, area: PinArea, side: PinSide, otherArea?: PinArea): ResolvedVoid =>
  ({
    ...makeVoid({ id, title: id, zone: PIN_AREA_ZONES[area], pin: { area, side, label: id, ...(otherArea === undefined ? {} : { otherArea }) } }),
    origin: "vehicle",
    originName: "Example",
  }) as ResolvedVoid;

/** One pin in each area in turn, then around again. */
const pinsInTurn = (count: number, side: PinSide = "not_stated") =>
  Array.from({ length: count }, (_, index) => pinned(`bin-${String(index).padStart(2, "0")}`, PIN_AREAS[index % PIN_AREAS.length] as PinArea, side));

const ONE_ROW_EACH = 12;
/** The narrowest gap between two pin circles that still leaves room for a line and its outline. */
const LINE_CLEARANCE = 60;

describe("placePins", () => {
  it("numbers pins from the front of the vehicle to the rear, whatever order they come in", () => {
    const pins = placePins([pinned("spare", "under_rear", "not_stated"), pinned("rear-seat", "rear_seat", "center"), pinned("frunk", "engine_bay", "center"), pinned("glove", "instrument_panel", "not_stated")], "pickup");

    expect(pins.map((pin) => [pin.number, pin.entry.id])).toEqual([[1, "frunk"], [2, "glove"], [3, "rear-seat"], [4, "spare"]]);
  });

  it("puts the passenger side above the centerline and the driver side below it (front at left)", () => {
    const [center, driver, passenger] = (["center", "driver", "passenger"] as const).map((side) => placePins([pinned(side, "rear_seat", side)], "sedan")[0]);

    expect(passenger?.spots[0]?.y).toBeLessThan(center?.spots[0]?.y ?? 0);
    expect(driver?.spots[0]?.y).toBeGreaterThan(center?.spots[0]?.y ?? 0);
    expect(passenger?.at.y).toBeLessThan(passenger?.spots[0]?.y ?? 0);
    expect(driver?.at.y).toBeGreaterThan(driver?.spots[0]?.y ?? 0);
  });

  it("points an area with no stated side at the centerline", () => {
    const [entry] = placePins([pinned("bin", "cargo_area", "not_stated")], "pickup");

    expect(entry?.spots).toEqual([{ x: expect.any(Number), y: diagramLayout("pickup").height / 2 }]);
  });

  it("points at both sides when the source names both", () => {
    const [entry] = placePins([pinned("bins", "cargo_area", "both")], "pickup");
    const middle = diagramLayout("pickup").height / 2;

    expect(entry?.spots).toHaveLength(2);
    expect(entry?.spots.map(({ y }) => Math.sign(y - middle)).sort()).toEqual([-1, 1]);
  });

  it("points at a door on each side when the source does not say which", () => {
    const [entry] = placePins([pinned("pocket", "front_doors", "not_stated")], "sedan");
    const [passengerDoors, driverDoors] = diagramLayout("sedan").zones.doors_pillars_rockers;

    expect(entry?.spots.map(({ y }) => y).sort((a, b) => a - b)).toEqual([passengerDoors, driverDoors].map((rect) => (rect?.y ?? 0) + (rect?.h ?? 0) / 2));
  });

  it("points at both places when the card covers two", () => {
    const [entry] = placePins([pinned("tow", "under_front", "not_stated", "under_rear")], "suv");
    const { outline } = diagramLayout("suv");

    expect(entry?.spots).toHaveLength(2);
    expect(Math.min(...(entry?.spots ?? []).map(({ x }) => x))).toBeLessThan(outline.x + outline.w * 0.2);
    expect(Math.max(...(entry?.spots ?? []).map(({ x }) => x))).toBeGreaterThan(outline.x + outline.w * 0.8);
  });

  describe.each(BODY_TYPES)("on a %s", (bodyType) => {
    it.each([1, ONE_ROW_EACH, ONE_ROW_EACH + 1, MAX_PINS])("keeps %i pin targets clear of each other, of the body and inside the drawing", (count) => {
      const pins = placePins(pinsInTurn(count), bodyType);
      const view = pinnedViewBox(bodyType, pins);
      const { outline } = diagramLayout(bodyType);

      expect(pins).toHaveLength(count);
      for (const [index, { at }] of pins.entries()) {
        expect(at.x - PIN_TARGET / 2).toBeGreaterThanOrEqual(view.x);
        expect(at.x + PIN_TARGET / 2).toBeLessThanOrEqual(view.x + view.w);
        expect(at.y - PIN_TARGET / 2).toBeGreaterThanOrEqual(view.y);
        expect(at.y + PIN_TARGET / 2).toBeLessThanOrEqual(view.y + view.h);
        expect(at.y + PIN_TARGET / 2 <= outline.y || at.y - PIN_TARGET / 2 >= outline.y + outline.h).toBe(true);
        for (const other of pins.slice(index + 1)) {
          expect(Math.max(Math.abs(at.x - other.at.x), Math.abs(at.y - other.at.y))).toBeGreaterThanOrEqual(PIN_TARGET);
        }
      }
    });

    it("leads the line of a pin in the far row straight past the pins in the near row", () => {
      const pins = placePins(pinsInTurn(MAX_PINS), bodyType);
      const { outline } = diagramLayout(bodyType);
      const outside = (y: number) => Math.max(outline.y - y, y - (outline.y + outline.h));
      const far = pins.filter(({ at }) => outside(at.y) > PIN_TARGET);

      expect(far.length).toBeGreaterThan(0);
      for (const pin of far) {
        const [start, turn] = pin.line;
        expect(start).toEqual(pin.at);
        expect(turn?.x).toBe(pin.at.x);
        const passed = pins.filter(({ at }) => at !== pin.at && Math.sign(at.y - outline.y) === Math.sign(pin.at.y - outline.y) && outside(at.y) < outside(pin.at.y));
        for (const { at } of passed) {
          expect(Math.abs(at.x - pin.at.x)).toBeGreaterThanOrEqual(LINE_CLEARANCE);
          expect(outside(turn?.y ?? NaN)).toBeLessThanOrEqual(outside(at.y) - PIN_TARGET / 2);
        }
      }
    });

    it("points every area and side inside a region of its own zone, or the body for the underbody", () => {
      const { zones, outline } = diagramLayout(bodyType);
      for (const area of PIN_AREAS) {
        const zone = PIN_AREA_ZONES[area];
        const regions = zone === "undercarriage_bumpers" ? [outline] : zones[zone];
        for (const side of PIN_SIDES.filter((value) => hasPinSide(area, value))) {
          for (const { x, y } of placePins([pinned(area, area, side)], bodyType)[0]?.spots ?? [{ x: -1, y: -1 }]) {
            expect(regions.some((rect) => x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h), `${area} ${side}`).toBe(true);
          }
        }
      }
    });
  });

  it("only makes the drawing taller for a second row of pins", () => {
    const heightOf = (count: number) => pinnedViewBox("minivan", placePins(pinsInTurn(count), "minivan")).h;

    expect(heightOf(1)).toBe(heightOf(ONE_ROW_EACH));
    expect(heightOf(ONE_ROW_EACH + 1)).toBe(heightOf(ONE_ROW_EACH) + PIN_TARGET);
    expect(heightOf(MAX_PINS)).toBe(heightOf(ONE_ROW_EACH) + 2 * PIN_TARGET);
  });

  it("keeps pins on the side their source states, however many there are", () => {
    const pins = placePins(pinsInTurn(MAX_PINS / 2, "both").map((entry, index) => pinned(entry.id, index % 2 === 0 ? "front_seats" : "cargo_area", "driver")), "minivan");

    const { outline } = diagramLayout("minivan");
    expect(pins).toHaveLength(MAX_PINS / 2);
    expect(pins.filter(({ at }) => at.y < outline.y)).toEqual([]);
  });

  it("refuses more pins than the drawing has room for", () => {
    expect(() => placePins(pinsInTurn(MAX_PINS + 1), "suv")).toThrow(String(MAX_PINS));
  });
});

describe("cabinSeats", () => {
  it.each(BODY_TYPES)("draws both front seats inside the cabin of a %s, clear of the console between them", (bodyType) => {
    const { zones } = diagramLayout(bodyType);
    const cabin = zones.cabin_seats_floor[0];
    const console = zones.dash_console[1];
    const { front, rear } = cabinSeats(bodyType, []);

    expect(rear).toBeNull();
    expect(front).toHaveLength(2);
    for (const seat of front) {
      expect(seat.h).toBeGreaterThan(0);
      expect(seat.x).toBeGreaterThanOrEqual(cabin?.x ?? Infinity);
      expect(seat.y).toBeGreaterThanOrEqual(cabin?.y ?? Infinity);
      expect(seat.y + seat.h).toBeLessThanOrEqual((cabin?.y ?? 0) + (cabin?.h ?? 0));
    }
    const [passenger, driver] = [...front].sort((a, b) => a.y - b.y);
    expect((passenger?.y ?? 0) + (passenger?.h ?? 0)).toBeLessThanOrEqual(console?.y ?? 0);
    expect(driver?.y ?? 0).toBeGreaterThanOrEqual((console?.y ?? 0) + (console?.h ?? 0));
  });

  it("draws a rear seat when a card's second place is the rear seat", () => {
    expect(cabinSeats("suv", [pinned("battery", "front_seats", "not_stated", "rear_seat")]).rear).not.toBeNull();
    expect(cabinSeats("suv", [pinned("battery", "front_seats", "not_stated")]).rear).toBeNull();
  });
});

describe("the zones behind the pins", () => {
  // Over all of a zone's shapes: a door strip alone is narrower, and has its zone chip as the full-size target.
  it.each(BODY_TYPES)("each span 44 px both ways on a 320 px phone: %s", (bodyType) => {
    const { zones } = diagramLayout(bodyType);
    for (const zone of ZONE_IDS) {
      const rects = zones[zone];
      const width = Math.max(...rects.map(({ x, w }) => x + w)) - Math.min(...rects.map(({ x }) => x));
      const height = Math.max(...rects.map(({ y, h }) => y + h)) - Math.min(...rects.map(({ y }) => y));
      expect(Math.min(width, height), zone).toBeGreaterThanOrEqual(PIN_TARGET);
    }
  });
});
