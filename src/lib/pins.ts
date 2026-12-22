import { DIAGRAM_WIDTH, diagramLayout, type DiagramLayout, type Point, type Rect } from "@/lib/diagram";
import type { BodyType, PinArea, PinSide } from "@/schemas/enums";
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
export const MAX_PINS = PINS_PER_ROW * 2;
/** How far the driver and passenger sides sit from the centerline, as a share of the body width. */
const SIDE_OFFSET = 0.25;
/** Shares of the cabin's length: under the front part of the cabin, and the rear seat. */
const UNDER_CABIN = 0.45;
const REAR_SEAT = 0.78;
/** How far ahead of the rear bumper the rear underbody spot sits. */
const AHEAD_OF_BUMPER = 45;

export interface PlacedPin {
  readonly entry: ResolvedVoid;
  /** 1 at the front of the vehicle, counting toward the rear. */
  readonly number: number;
  /** The spot on the vehicle the pin points to. */
  readonly spot: Point;
  /** The center of the numbered pin. */
  readonly at: Point;
}

type PinnedEntry = ResolvedVoid & { readonly pin: NonNullable<ResolvedVoid["pin"]> };

const isPinned = (entry: ResolvedVoid): entry is PinnedEntry => entry.pin !== undefined;

const FRONT_SEAT = { start: 0.06, length: 0.28 };
const REAR_BENCH_LENGTH = 0.28;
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
  const front = { x: cabin.x + cabin.w * FRONT_SEAT.start, w: cabin.w * FRONT_SEAT.length, h: console.y - cabin.y - 2 * SEAT_MARGIN, rx: 14 };
  const bench = { x: cabin.x + cabin.w * (REAR_SEAT - REAR_BENCH_LENGTH / 2), y: cabin.y + SEAT_MARGIN, w: cabin.w * REAR_BENCH_LENGTH, h: cabin.h - 2 * SEAT_MARGIN, rx: 14 };
  const passengerY = cabin.y + SEAT_MARGIN;
  return {
    front: [{ ...front, y: passengerY }, { ...front, y: 2 * (outline.y + outline.h / 2) - passengerY - front.h }],
    rear: voids.some((entry) => entry.pin?.area === "rear_seat") ? bench : null,
  };
}

/** Whether these areas can be shown as pins: all of them, so none is ever left off the drawing. */
export function hasPins(voids: readonly ResolvedVoid[]): boolean {
  return voids.length > 0 && voids.every(isPinned);
}

const centerX = (rect: Rect | undefined): number => (rect === undefined ? 0 : rect.x + rect.w / 2);

function areaX(area: PinArea, { zones, outline }: DiagramLayout): number {
  const [cabin] = zones.cabin_seats_floor;
  const [rearBumper] = zones.undercarriage_bumpers.slice(1);
  const [panel, console] = zones.dash_console;
  switch (area) {
    case "instrument_panel":
      return centerX(panel);
    case "front_console":
      return centerX(console);
    case "rear_seat":
      return cabin === undefined ? centerX(outline) : cabin.x + cabin.w * REAR_SEAT;
    case "under_cabin":
      return cabin === undefined ? centerX(outline) : cabin.x + cabin.w * UNDER_CABIN;
    case "cargo_area":
      return centerX(zones.cargo_trunk_quarters[0]);
    case "under_rear":
      return rearBumper === undefined ? centerX(outline) : rearBumper.x - AHEAD_OF_BUMPER;
  }
}

/** Seen from above with the front at left, the passenger side (US and Canada) is the upper one. */
function sideY(side: PinSide, { outline }: DiagramLayout): number {
  const middle = outline.y + outline.h / 2;
  if (side === "passenger") return middle - outline.h * SIDE_OFFSET;
  return side === "driver" ? middle + outline.h * SIDE_OFFSET : middle;
}

type Unplaced = Omit<PlacedPin, "at">;

/** Splits pins between the rows: each side to its own, the rest to whichever has fewer. */
function splitRows(pins: readonly Unplaced[]): { readonly above: readonly Unplaced[]; readonly below: readonly Unplaced[] } {
  const sideOf = (pin: Unplaced) => pin.entry.pin?.side;
  const start = {
    above: pins.filter((pin) => sideOf(pin) === "passenger"),
    below: pins.filter((pin) => sideOf(pin) === "driver"),
  };
  const rest = pins.filter((pin) => sideOf(pin) !== "passenger" && sideOf(pin) !== "driver");
  const filled = rest.reduce(
    (rows, pin) => (rows.above.length < rows.below.length ? { ...rows, above: [...rows.above, pin] } : { ...rows, below: [...rows.below, pin] }),
    start,
  );
  const inOrder = (row: readonly Unplaced[]) => [...row].sort((a, b) => a.number - b.number);
  // A side with more pins than one row holds spills into the other.
  const above = inOrder([...filled.above.slice(0, PINS_PER_ROW), ...filled.below.slice(PINS_PER_ROW)]);
  const below = inOrder([...filled.below.slice(0, PINS_PER_ROW), ...filled.above.slice(PINS_PER_ROW)]);
  return { above, below };
}

/** Each pin as close to its spot as the ones beside it allow: pushed right, then back inside the edge. */
function spreadRow(row: readonly Unplaced[], y: number): PlacedPin[] {
  const half = PIN_TARGET / 2;
  const pushed = row.reduce<number[]>((xs, { spot }) => [...xs, Math.max(spot.x, half, (xs.at(-1) ?? -Infinity) + PIN_TARGET)], []);
  const fitted = pushed.reduceRight<number[]>((xs, x) => [Math.min(x, (xs[0] ?? DIAGRAM_WIDTH + half) - PIN_TARGET), ...xs], []);
  return row.map((pin, index) => ({ ...pin, at: { x: fitted[index] ?? half, y } }));
}

/** Numbers the areas from the front of the vehicle to the rear and places a pin for each. */
export function placePins(voids: readonly ResolvedVoid[], bodyType: BodyType): PlacedPin[] {
  const pinned = voids.filter(isPinned);
  if (pinned.length > MAX_PINS) throw new Error(`the schematic has room for ${MAX_PINS} pins, got ${pinned.length}`);
  const layout = diagramLayout(bodyType);
  const { outline } = layout;
  const numbered = pinned
    .map((entry) => ({ entry, spot: { x: areaX(entry.pin.area, layout), y: sideY(entry.pin.side, layout) } }))
    .sort((a, b) => a.spot.x - b.spot.x || a.entry.title.localeCompare(b.entry.title))
    .map((pin, index) => ({ ...pin, number: index + 1 }));
  const { above, below } = splitRows(numbered);
  const offset = ROW_GAP + PIN_TARGET / 2;
  return [...spreadRow(above, outline.y - offset), ...spreadRow(below, outline.y + outline.h + offset)].sort((a, b) => a.number - b.number);
}

/** The part of the drawing to show: the vehicle with a row of pins above and below it. */
export function pinnedViewBox(bodyType: BodyType): Rect {
  const { outline, width } = diagramLayout(bodyType);
  const row = ROW_GAP + PIN_TARGET;
  return { x: 0, y: outline.y - row, w: width, h: outline.h + 2 * row };
}
