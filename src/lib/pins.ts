import { DIAGRAM_WIDTH, diagramLayout, type DiagramLayout, type Point, type Rect } from "@/lib/diagram";
import { DOOR_PIN_AREAS, type BodyType, type PinArea, type PinSide } from "@/schemas/enums";
import type { ResolvedVoid } from "./resolve";

/**
 * Numbered pins for the schematic: one per model-specific inspection area, set in a row above and a
 * row below the vehicle with a line to the spot. Keeping them off the vehicle leaves every pin a
 * 44 px target, even where two areas are side by side. Not to scale, like the schematic itself.
 */

/** A pin's square target in schematic units: 44 px in the 288 px a 320 px wide phone leaves it. */
export const PIN_TARGET = 154;
/** Between the body and the pins, so no target touches the vehicle's zones or wheels. */
const ROW_GAP = 26;
const PINS_PER_ROW = Math.floor(DIAGRAM_WIDTH / PIN_TARGET);
/** Pins alternating between two rows stand this far apart: the far pins' lines pass between the near pins. */
const STAGGERED_STEP = 90;
const STAGGERED_PER_SIDE = Math.floor((DIAGRAM_WIDTH - PIN_TARGET) / STAGGERED_STEP) + 1;
export const MAX_PINS = STAGGERED_PER_SIDE * 2;
/** How far the driver and passenger sides sit from the centerline, as a share of the body width. */
const SIDE_OFFSET = 0.25;
/** Shares of the cabin's length, front to rear. */
const CABIN_FRONT = 0.03;
const FRONT_SEATS = 0.23;
const MID_CABIN = 0.5;
const REAR_SEAT = 0.78;
/** How far ahead of the rear bumper the tailgate and the rear underbody spots sit. */
const TAILGATE_INSET = 12;
const AHEAD_OF_BUMPER = 45;

export interface PlacedPin {
  readonly entry: ResolvedVoid;
  /** 1 at the front of the vehicle, counting toward the rear. */
  readonly number: number;
  /** The spots on the vehicle the pin points to: one, or one per side and place the card covers. */
  readonly spots: readonly Point[];
  /** The center of the numbered pin. */
  readonly at: Point;
  /** From the pin to each of its spots in turn. */
  readonly line: readonly Point[];
}

type PinnedEntry = ResolvedVoid & { readonly pin: NonNullable<ResolvedVoid["pin"]> };

const isPinned = (entry: ResolvedVoid): entry is PinnedEntry => entry.pin !== undefined;

const SEAT_LENGTH = 0.28;
const SEAT_MARGIN = 9;

export interface Seats {
  readonly front: readonly Rect[];
  /** Null unless an area is pinned to it: the sources, not the body type, say there is a rear seat. */
  readonly rear: Rect | null;
}

/** Seat outlines that show where in the cabin a pin points. Decorative and not to scale. */
export function cabinSeats(bodyType: BodyType, voids: readonly ResolvedVoid[]): Seats {
  const { zones, outline } = diagramLayout(bodyType);
  const [cabin] = zones.cabin_seats_floor;
  const [, console] = zones.dash_console;
  if (cabin === undefined || console === undefined) return { front: [], rear: null };
  const seatAt = (share: number) => ({ x: cabin.x + cabin.w * (share - SEAT_LENGTH / 2), w: cabin.w * SEAT_LENGTH, rx: 14 });
  const front = { ...seatAt(FRONT_SEATS), h: console.y - cabin.y - 2 * SEAT_MARGIN };
  const passengerY = cabin.y + SEAT_MARGIN;
  return {
    front: [{ ...front, y: passengerY }, { ...front, y: 2 * (outline.y + outline.h / 2) - passengerY - front.h }],
    rear: voids.some(({ pin }) => pin?.area === "rear_seat" || pin?.otherArea === "rear_seat")
      ? { ...seatAt(REAR_SEAT), y: passengerY, h: cabin.h - 2 * SEAT_MARGIN }
      : null,
  };
}

const centerX = (rect: Rect | undefined): number => (rect === undefined ? 0 : rect.x + rect.w / 2);
const centerY = (rect: Rect | undefined): number => (rect === undefined ? 0 : rect.y + rect.h / 2);

function areaX(area: PinArea, { zones, outline }: DiagramLayout): number {
  const [cabin = outline] = zones.cabin_seats_floor;
  const [frontBumper, rearBumper = outline] = zones.undercarriage_bumpers;
  const [panel, console] = zones.dash_console;
  const inCabin = (share: number) => cabin.x + cabin.w * share;
  switch (area) {
    case "engine_bay":
      return centerX(zones.engine_bay_firewall[0]);
    case "instrument_panel":
      return centerX(panel);
    case "front_console":
      return centerX(console);
    case "overhead":
    case "front_footwell":
      return inCabin(CABIN_FRONT);
    case "front_seats":
    case "front_doors":
      return inCabin(FRONT_SEATS);
    case "behind_front_seats":
    case "under_cabin":
      return inCabin(MID_CABIN);
    case "rear_seat":
    case "rear_doors":
      return inCabin(REAR_SEAT);
    case "cargo_area":
      return centerX(zones.cargo_trunk_quarters[0]);
    case "tailgate":
      return rearBumper.x - TAILGATE_INSET;
    case "under_front":
      return centerX(frontBumper);
    case "under_rear":
      return rearBumper.x - AHEAD_OF_BUMPER;
  }
}

/** Seen from above with the front at left, the passenger side (US and Canada) is the upper one. */
function sideYs(area: PinArea, side: PinSide, { zones, outline }: DiagramLayout): number[] {
  const middle = centerY(outline);
  const isDoor = DOOR_PIN_AREAS.has(area);
  const [passengerDoors, driverDoors] = zones.doors_pillars_rockers;
  const passenger = isDoor ? centerY(passengerDoors) : middle - outline.h * SIDE_OFFSET;
  const driver = isDoor ? centerY(driverDoors) : middle + outline.h * SIDE_OFFSET;
  if (side === "passenger") return [passenger];
  if (side === "driver") return [driver];
  // A door is never in the middle: with no side stated, the pin points at the door on each side.
  return side === "both" || isDoor ? [passenger, driver] : [middle];
}

/** One spot per place and side, in the order a line can visit them: out along one side, back along the other. */
function pinSpots({ area, otherArea, side }: PinnedEntry["pin"], layout: DiagramLayout): Point[] {
  const places = (otherArea === undefined ? [area] : [area, otherArea])
    .map((place) => ({ x: areaX(place, layout), ys: sideYs(place, side, layout) }))
    .sort((a, b) => a.x - b.x);
  const alongFirst = places.flatMap(({ x, ys: [y] }) => (y === undefined ? [] : [{ x, y }]));
  const alongSecond = places.flatMap(({ x, ys: [, y] }) => (y === undefined ? [] : [{ x, y }]));
  return [...alongFirst, ...alongSecond.reverse()];
}

interface Unplaced extends Omit<PlacedPin, "at" | "line"> {
  /** The front-most spot, which decides the pin's number and place in its row. */
  readonly x: number;
}

interface Rows {
  readonly above: readonly Unplaced[];
  readonly below: readonly Unplaced[];
}

/** Splits pins between above and below: each side to its own, the rest to whichever has fewer. */
function splitRows(pins: readonly Unplaced[]): Rows {
  const sideOf = (pin: Unplaced) => pin.entry.pin?.side;
  const start = {
    above: pins.filter((pin) => sideOf(pin) === "passenger"),
    below: pins.filter((pin) => sideOf(pin) === "driver"),
  };
  const rest = pins.filter((pin) => sideOf(pin) !== "passenger" && sideOf(pin) !== "driver");
  const filled = rest.reduce<Rows>(
    (rows, pin) => (rows.above.length < rows.below.length ? { ...rows, above: [...rows.above, pin] } : { ...rows, below: [...rows.below, pin] }),
    start,
  );
  const inOrder = (row: readonly Unplaced[]) => [...row].sort((a, b) => a.number - b.number);
  // A pin leaves its stated side only when that side's two rows are full.
  const share = MAX_PINS / 2;
  return {
    above: inOrder([...filled.above.slice(0, share), ...filled.below.slice(share)]),
    below: inOrder([...filled.below.slice(0, share), ...filled.above.slice(share)]),
  };
}

/** Each pin as close to its spot as the ones beside it allow: pushed right, then back inside the edge. */
function spreadAlong(xs: readonly number[], step: number): number[] {
  const half = PIN_TARGET / 2;
  const pushed = xs.reduce<number[]>((placed, x) => [...placed, Math.max(x, half, (placed.at(-1) ?? -Infinity) + step)], []);
  return pushed.reduceRight<number[]>((placed, x) => [Math.min(x, (placed[0] ?? DIAGRAM_WIDTH - half + step) - step), ...placed], []);
}

/**
 * Places one side's pins outside the body at `edge`; `outward` is -1 above it and 1 below. More than
 * one row holds alternate between a near and a far row, and a far pin's line first runs straight in,
 * between the near pins, before it turns to its spot.
 */
function placeSide(row: readonly Unplaced[], edge: number, outward: 1 | -1): PlacedPin[] {
  const staggered = row.length > PINS_PER_ROW;
  const xs = spreadAlong(row.map(({ x }) => x), staggered ? STAGGERED_STEP : PIN_TARGET);
  const nearSide = edge + outward * ROW_GAP;
  return row.map(({ entry, number, spots }, index) => {
    const isFar = staggered && index % 2 === 1;
    const at = { x: xs[index] ?? 0, y: nearSide + outward * PIN_TARGET * (isFar ? 1.5 : 0.5) };
    // The spots start on the passenger side; a pin below the vehicle meets the driver side first.
    const inward = outward === 1 ? [...spots].reverse() : spots;
    return { entry, number, spots, at, line: [at, ...(isFar ? [{ x: at.x, y: nearSide }] : []), ...inward] };
  });
}

/** Numbers the areas from the front of the vehicle to the rear and places a pin for each. */
export function placePins(voids: readonly ResolvedVoid[], bodyType: BodyType): PlacedPin[] {
  const pinned = voids.filter(isPinned);
  if (pinned.length > MAX_PINS) throw new Error(`the schematic has room for ${MAX_PINS} pins, got ${pinned.length}`);
  const layout = diagramLayout(bodyType);
  const { outline } = layout;
  const numbered = pinned
    .map((entry) => ({ entry, spots: pinSpots(entry.pin, layout) }))
    .map((pin) => ({ ...pin, x: Math.min(...pin.spots.map(({ x }) => x)) }))
    .sort((a, b) => a.x - b.x || a.entry.title.localeCompare(b.entry.title))
    .map((pin, index) => ({ ...pin, number: index + 1 }));
  const { above, below } = splitRows(numbered);
  return [...placeSide(above, outline.y, -1), ...placeSide(below, outline.y + outline.h, 1)].sort((a, b) => a.number - b.number);
}

/** The part of the drawing to show: the vehicle and every pin, with at least one row above and below. */
export function pinnedViewBox(bodyType: BodyType, pins: readonly PlacedPin[]): Rect {
  const { outline, width } = diagramLayout(bodyType);
  const row = ROW_GAP + PIN_TARGET;
  const ys = pins.map(({ at }) => at.y);
  const top = Math.min(outline.y - row, ...ys.map((y) => y - PIN_TARGET / 2));
  const bottom = Math.max(outline.y + outline.h + row, ...ys.map((y) => y + PIN_TARGET / 2));
  return { x: 0, y: top, w: width, h: bottom - top };
}
