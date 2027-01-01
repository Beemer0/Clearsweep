import type { BodyType, PinArea, PinSide } from "@/schemas/enums";
import type { ResolvedVoid } from "./resolve";
import { BODY_SPECS, CENTER_X, SEAT_LENGTH, type BodySpec, type Point, type Rect } from "./vehicle-bodies";

/**
 * Where each spot is drawn on the vehicle, and where its name stands beside it: driver side at left,
 * passenger side at right, joined by a line. Not to scale, like the drawing itself.
 */

/** The names stand on a grid of rows as tall as the drawing, so CSS can place them without measuring. */
export const LABEL_ROWS = 120;
/** From one name to the next in drawing units: 47 px where a 320 px wide phone draws the vehicle. */
export const LABEL_STEP = 155;
export const MAX_SPOTS = 20;
/** What the drawing's least height on a wider screen has room for (--stage-height in drawing.css), 44 px each. */
export const MAX_NAMES_PER_SIDE = 10;
/** Around the vehicle: room for its mirrors at the sides, and a little air at both ends. */
const SIDE_MARGIN = 36;
const END_MARGIN = 20;
/** How far a line runs straight out from its name before it turns to its spot. */
const LINE_LEAD = 18;
/** How far inside a shape its line ends. */
const ANCHOR_INSET = 11;
/** From the body's side to where shapes in the cabin start. */
const SHAPE_INSET = 26;
const SHAPE_RADIUS = 9;
/** Between shapes that share a place. */
const SPLIT_GAP = 6;
/** Smaller than this, a part of a shared place could not be seen or pressed. */
const MIN_PART = 5;

export interface Spot {
  readonly entry: ResolvedVoid;
  /** 1 at the nose, counting toward the tail. Printed only. */
  readonly number: number;
  readonly boxes: readonly Rect[];
  /** False when the source does not say which side: the shape is dashed. A guide has only typical spots, never dashed. */
  readonly sideStated: boolean;
  readonly labelSide: "left" | "right";
  /** The grid row the name is centered on, 1 to LABEL_ROWS. */
  readonly row: number;
  /** From the name to the shape. */
  readonly line: readonly [start: Point, turn: Point, end: Point];
}

export interface SpotLayout {
  readonly spots: readonly Spot[];
  /** The SVG viewBox. Its left and right edges are where the names start. */
  readonly view: { readonly x: number; readonly y: number; readonly w: number; readonly h: number };
}

interface Place {
  readonly bodyType: BodyType;
  readonly spec: BodySpec;
  readonly side: PinSide;
  /** Half the cabin's width. */
  readonly half: number;
  readonly front: number;
  /** The second seat row, or where it would be. */
  readonly rear: number;
}

const rect = (x: number, y: number, w: number, h: number, rx = SHAPE_RADIUS): Rect => ({ x, y, w, h, rx });

/** Boxes at one height in the cabin, each `share` of its half wide. No side stated: across the middle. */
function across({ half, side }: Place, y: number, h: number, share = 0.72): Rect[] {
  const driver = rect(CENTER_X - half, y, half * share, h);
  const passenger = rect(CENTER_X + half - half * share, y, half * share, h);
  if (side === "driver") return [driver];
  if (side === "passenger") return [passenger];
  if (side === "both") return [driver, passenger];
  return side === "center" ? [rect(CENTER_X - half * 0.3, y, half * 0.6, h)] : [rect(CENTER_X - half * 0.82, y, half * 1.64, h)];
}

/** A strip `w` wide along one or both sides of the vehicle, centered `offset` from the centerline. */
function along({ side }: Place, offset: number, y: number, w: number, h: number): Rect[] {
  const driver = rect(CENTER_X - offset - w / 2, y, w, h, w / 2);
  const passenger = rect(CENTER_X + offset - w / 2, y, w, h, w / 2);
  if (side === "driver") return [driver];
  // A door is never in the middle: with no side stated, the door on each side is drawn.
  return side === "passenger" ? [passenger] : [driver, passenger];
}

const door = (place: Place, y: number): Rect[] => along(place, place.spec.halfWidth - 8, y, 16, 92);
/** At one end: the half on the stated side, or `whole` when the source gives no side. */
function endHalf({ half, side }: Place, whole: Rect): Rect[] {
  const driver = { ...whole, x: CENTER_X - half * 0.7, w: half * 0.62, rx: SHAPE_RADIUS };
  const passenger = { ...driver, x: CENTER_X + half * 0.08 };
  if (side === "driver") return [driver];
  if (side === "passenger") return [passenger];
  return side === "both" ? [driver, passenger] : [whole];
}

/** Across the vehicle at one end, or on its stated side. */
const end = (place: Place, y: number, h: number): Rect[] => endHalf(place, rect(CENTER_X - place.half * 0.7, y, place.half * 1.4, h));

function instrumentPanel(place: Place): Rect[] {
  const { half, side, spec } = place;
  const y = spec.windshield + 18;
  const driver = rect(CENTER_X - half + 4, y, half - 26, 34);
  const passenger = rect(CENTER_X + 20, y, half - 26, 34);
  if (side === "driver") return [driver];
  if (side === "passenger") return [passenger];
  if (side === "both") return [driver, passenger];
  return side === "center" ? [rect(CENTER_X - 20, y - 6, 40, 36)] : [rect(CENTER_X - half + 8, y - 2, half * 2 - 16, 34)];
}

function cargoArea(place: Place): Rect[] {
  const { half, side, spec } = place;
  const [start, stop] = spec.cargo;
  if (side === "not_stated") return [rect(CENTER_X - half * 0.5, start + 4, half * 1.44, stop - start - 8)];
  return side === "center" ? across(place, start + 4, stop - start - 8) : across(place, start, stop - start, 0.36);
}

function underCabin(place: Place): Rect[] {
  const { front, rear, side, spec, half } = place;
  if (side === "both") return along(place, half * 0.55, spec.hood + 20, 22, spec.length - spec.hood - 120);
  const tail = spec.seats.length > 1 ? rear + 40 : front + 190;
  return across(place, front + 60, Math.max(150, tail - front - 60), 0.8);
}

function pillars(place: Place): Rect[] {
  const { bodyType, front, spec } = place;
  const ys = [spec.windshield - 12, front + 92, ...(bodyType === "cargo_van" ? [] : [spec.roof - 40])];
  return ys.flatMap((y) => along(place, spec.halfWidth - 8, y, 16, 34));
}

const AREA_BOXES: Readonly<Record<PinArea, (place: Place) => Rect[]>> = {
  engine_bay: (place) => across(place, 62, place.spec.hood - 92),
  instrument_panel: instrumentPanel,
  front_console: ({ front }) => [rect(CENTER_X - 15, front + 6, 30, 92)],
  overhead: (place) =>
    place.side === "both"
      ? along(place, place.half - 8, place.spec.windshield + 60, 14, place.spec.roof - place.spec.windshield - 110)
      : [rect(CENTER_X - 27, place.spec.windshield + 62, 54, 20)],
  front_footwell: (place) => across(place, place.spec.windshield + 62, 30, 0.7),
  front_seats: (place) => (place.side === "center" ? [rect(CENTER_X - 22, place.front + 4, 44, 84)] : across(place, place.front + 2, 84)),
  behind_front_seats: (place) => across(place, (place.front + SEAT_LENGTH + place.rear) / 2 - 24, 48),
  rear_seat: (place) => across(place, place.rear + 4, 76),
  front_doors: (place) => door(place, place.front - 6),
  rear_doors: (place) => door(place, place.rear - 6),
  pillars,
  rockers: (place) => along(place, place.spec.halfWidth + 6, place.spec.windshield + 30, 11, place.spec.roof - place.spec.windshield - 60),
  cargo_front: (place) => [rect(CENTER_X - place.half * 0.95, place.spec.cargo[0] - 32, place.half * 1.9, 18)],
  cargo_area: cargoArea,
  tailgate: (place) => end(place, place.spec.length - 34, 22),
  bumpers: (place) => [...end(place, 18, 22), ...end(place, place.spec.length - 32, 22)],
  under_front: (place) => end(place, 22, 26),
  under_cabin: underCabin,
  under_rear: (place) => endHalf(place, rect(CENTER_X - 46, place.spec.length - (place.spec.bed === undefined ? 130 : 150), 92, 80, 40)),
};

function boxesFor(bodyType: BodyType, area: PinArea, side: PinSide): Rect[] {
  const spec = BODY_SPECS[bodyType];
  const [front, rear = front + 150] = spec.seats;
  return AREA_BOXES[area]({ bodyType, spec, side, half: spec.halfWidth - SHAPE_INSET, front, rear });
}

/** The part of a shared place that spot `index` of `count` gets. Always front to back: side by side would suggest a side. */
function part(box: Rect, index: number, count: number): Rect {
  if (count === 1) return box;
  const h = (box.h - SPLIT_GAP * (count - 1)) / count;
  if (h < MIN_PART) throw new Error(`${count} spots do not fit in one place on the drawing`);
  return { ...box, y: box.y + index * (h + SPLIT_GAP), h, rx: Math.min(box.rx, h / 2) };
}

interface Placed {
  readonly entry: ResolvedVoid;
  /** Its shapes in the first place it covers: the line ends on one of these. */
  readonly main: readonly Rect[];
  readonly boxes: readonly Rect[];
}

const areasOf = ({ pin }: ResolvedVoid): PinArea[] => (pin.otherArea === undefined ? [pin.area] : [pin.area, pin.otherArea]);

const isSameBox = (a: Rect, b: Rect) => a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h;

/** Draws each spot at its place; spots that would be drawn as the same box split it, so each can be pressed. */
function place(voids: readonly ResolvedVoid[], bodyType: BodyType): Placed[] {
  const whole = (entry: ResolvedVoid) => areasOf(entry).flatMap((area) => boxesFor(bodyType, area, entry.pin.side));
  const mine = (entry: ResolvedVoid, box: Rect) => {
    const group = voids.filter((other) => whole(other).some((candidate) => isSameBox(candidate, box)));
    return part(box, group.indexOf(entry), group.length);
  };
  return voids.map((entry) => ({
    entry,
    main: boxesFor(bodyType, entry.pin.area, entry.pin.side).map((box) => mine(entry, box)),
    boxes: whole(entry).map((box) => mine(entry, box)),
  }));
}

function byPosition(a: Placed, b: Placed): number {
  const [boxA, boxB] = [a.main[0], b.main[0]];
  if (boxA === undefined || boxB === undefined) return 0;
  return boxA.y + boxA.h / 2 - (boxB.y + boxB.h / 2) || boxA.x - boxB.x || a.entry.title.localeCompare(b.entry.title);
}

/** Each stated side's names go to that side; the rest, front to rear, to whichever side has fewer. */
function splitSides(placed: readonly Placed[]): { readonly left: ReadonlySet<Placed>; readonly right: ReadonlySet<Placed> } {
  const stated = (side: PinSide) => placed.filter(({ entry }) => entry.pin.side === side);
  const rest = placed.filter(({ entry }) => entry.pin.side !== "driver" && entry.pin.side !== "passenger");
  const [left, right] = rest.reduce<readonly [readonly Placed[], readonly Placed[]]>(
    ([driver, passenger], spot) => (passenger.length < driver.length ? [driver, [...passenger, spot]] : [[...driver, spot], passenger]),
    [stated("driver"), stated("passenger")],
  );
  return { left: new Set(left), right: new Set(right) };
}

/** Each name as close to its spot as its neighbors allow: pushed down, then back up from the end. */
function spreadRows(wanted: readonly number[], step: number): number[] {
  const first = Math.ceil(step / 2);
  const last = LABEL_ROWS - Math.floor(step / 2);
  const pushed = wanted.reduce<number[]>((rows, row) => [...rows, Math.max(row, rows.length === 0 ? first : (rows.at(-1) ?? 0) + step)], []);
  return pushed.reduceRight<number[]>((rows, row) => [Math.min(row, rows.length === 0 ? last : (rows[0] ?? 0) - step), ...rows], []);
}

const clamp = (value: number, low: number, high: number) => Math.min(Math.max(value, low), high);

/** The point on the shape nearest its name, a little inside the edge. */
function anchor(main: readonly Rect[], labelSide: Spot["labelSide"], y: number): Point {
  const nearest = [...main].sort((a, b) => (labelSide === "left" ? a.x - b.x : b.x + b.w - (a.x + a.w)))[0] ?? rect(CENTER_X, y, 0, 0);
  const insetX = Math.min(ANCHOR_INSET, nearest.w / 2);
  const insetY = Math.min(ANCHOR_INSET, nearest.h / 2);
  return {
    x: labelSide === "left" ? nearest.x + insetX : nearest.x + nearest.w - insetX,
    y: clamp(y, nearest.y + insetY, nearest.y + nearest.h - insetY),
  };
}

function viewFor(bodyType: BodyType, namesPerSide: number): SpotLayout["view"] {
  const { halfWidth, length } = BODY_SPECS[bodyType];
  const namesNeed = (LABEL_STEP * LABEL_ROWS) / Math.floor(LABEL_ROWS / Math.max(namesPerSide, 1));
  const h = Math.max(length + 2 * END_MARGIN, namesNeed);
  return { x: CENTER_X - halfWidth - SIDE_MARGIN, y: (length - h) / 2, w: 2 * (halfWidth + SIDE_MARGIN), h };
}

/** Numbers the spots from nose to tail, draws each on the vehicle and gives its name a row beside it. */
export function layOutSpots(voids: readonly ResolvedVoid[], bodyType: BodyType): SpotLayout {
  if (voids.length > MAX_SPOTS) throw new Error(`the drawing has room for ${MAX_SPOTS} spots, got ${voids.length}`);
  const placed = place(voids, bodyType).sort(byPosition);
  const { left, right } = splitSides(placed);
  const namesPerSide = Math.max(left.size, right.size);
  if (namesPerSide > MAX_NAMES_PER_SIDE) throw new Error(`one side of the drawing has room for ${MAX_NAMES_PER_SIDE} names, got ${namesPerSide}`);
  const view = viewFor(bodyType, namesPerSide);
  const unitsPerRow = view.h / LABEL_ROWS;
  const step = Math.ceil(LABEL_STEP / unitsPerRow - 1e-9);
  const rowsFor = (side: ReadonlySet<Placed>) => {
    const names = placed.filter((spot) => side.has(spot));
    const wanted = names.map(({ main: [box] }) => Math.round(((box === undefined ? 0 : box.y + box.h / 2) - view.y) / unitsPerRow + 0.5));
    const rows = spreadRows(wanted, step);
    return new Map(names.map((spot, index) => [spot, rows[index] ?? 1]));
  };
  const rows = { left: rowsFor(left), right: rowsFor(right) };
  const spots = placed.map((spot, index): Spot => {
    const labelSide = left.has(spot) ? "left" : "right";
    const row = rows[labelSide].get(spot) ?? 1;
    const outward = labelSide === "left" ? -1 : 1;
    const start = { x: labelSide === "left" ? view.x : view.x + view.w, y: view.y + (row - 0.5) * unitsPerRow };
    return {
      entry: spot.entry,
      number: index + 1,
      boxes: spot.boxes,
      sideStated: spot.entry.pin.side !== "not_stated" || spot.entry.origin === "baseline",
      labelSide,
      row,
      line: [start, { x: start.x - outward * LINE_LEAD, y: start.y }, anchor(spot.main, labelSide, start.y)],
    };
  });
  return { spots, view };
}
