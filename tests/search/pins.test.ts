import { describe, expect, it } from "vitest";
import { diagramLayout } from "@/lib/diagram";
import { cabinSeats, MAX_PINS, PIN_TARGET, hasPins, pinnedViewBox, placePins } from "@/lib/pins";
import type { ResolvedVoid } from "@/lib/resolve";
import { BODY_TYPES, PIN_AREAS, PIN_AREA_ZONES, type PinArea, type PinSide } from "@/schemas/enums";
import { makeVoid } from "../support/factories";

const pinned = (id: string, area: PinArea, side: PinSide): ResolvedVoid =>
  ({ ...makeVoid({ id, title: id, zone: PIN_AREA_ZONES[area], pin: { area, side, label: id } }), origin: "vehicle", originName: "Example" }) as ResolvedVoid;

const unpinned = { ...makeVoid({ id: "no-pin" }), origin: "vehicle", originName: "Example" } as ResolvedVoid;

const FULL = Array.from({ length: MAX_PINS }, (_, index) =>
  pinned(`bin-${String(index).padStart(2, "0")}`, PIN_AREAS[index % PIN_AREAS.length] as PinArea, "not_stated"),
);

describe("hasPins", () => {
  it("is true only when there are areas and every one has a pin", () => {
    expect(hasPins([pinned("a", "cargo_area", "center")])).toBe(true);
    expect(hasPins([pinned("a", "cargo_area", "center"), unpinned])).toBe(false);
    expect(hasPins([])).toBe(false);
  });
});

describe("placePins", () => {
  it("numbers pins from the front of the vehicle to the rear, whatever order they come in", () => {
    const pins = placePins([pinned("spare", "under_rear", "not_stated"), pinned("rear-seat", "rear_seat", "center"), pinned("glove", "instrument_panel", "not_stated")], "pickup");

    expect(pins.map((pin) => [pin.number, pin.entry.id])).toEqual([[1, "glove"], [2, "rear-seat"], [3, "spare"]]);
  });

  it("puts the passenger side above the centerline and the driver side below it (front at left)", () => {
    const [center, driver, passenger] = (["center", "driver", "passenger"] as const).map((side) => placePins([pinned(side, "rear_seat", side)], "sedan")[0]);

    expect(passenger?.spot.y).toBeLessThan(center?.spot.y ?? 0);
    expect(driver?.spot.y).toBeGreaterThan(center?.spot.y ?? 0);
    expect(passenger?.at.y).toBeLessThan(passenger?.spot.y ?? 0);
    expect(driver?.at.y).toBeGreaterThan(driver?.spot.y ?? 0);
  });

  it("points an area with no stated side at the centerline", () => {
    const [entry] = placePins([pinned("bin", "cargo_area", "not_stated")], "pickup");

    expect(entry?.spot.y).toBe(diagramLayout("pickup").height / 2);
  });

  it.each(BODY_TYPES)("keeps every pin target clear of the others, of the body and inside the drawing (%s)", (bodyType) => {
    const pins = placePins(FULL, bodyType);
    const view = pinnedViewBox(bodyType);
    const { outline } = diagramLayout(bodyType);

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

  it.each(BODY_TYPES)("points each area inside a region of its own zone, or the body for the underbody (%s)", (bodyType) => {
    const { zones, outline } = diagramLayout(bodyType);
    for (const area of PIN_AREAS) {
      const [placed] = placePins([pinned(area, area, "center")], bodyType);
      const zone = PIN_AREA_ZONES[area];
      const regions = zone === "undercarriage_bumpers" ? [outline] : zones[zone];
      const { x, y } = placed?.spot ?? { x: -1, y: -1 };
      expect(regions.some((rect) => x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h), area).toBe(true);
    }
  });

  it("refuses more pins than the drawing has room for", () => {
    expect(() => placePins([...FULL, pinned("one-more", "cargo_area", "center")], "suv")).toThrow(/12/);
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
});
