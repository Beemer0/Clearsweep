import type { BodyType } from "@/schemas/enums";

/**
 * The five drawn vehicles, seen from above with the nose at the top and the driver at left (US and
 * Canada). Typical shapes, not to scale and not any particular model. Units are SVG user units.
 */

export interface Point {
  readonly x: number;
  readonly y: number;
}

export interface Rect {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly rx: number;
}

type Span = readonly [start: number, end: number];

export interface BodySpec {
  /** Nose to tail. */
  readonly length: number;
  readonly halfWidth: number;
  /** Where the hood, the windshield and the roof end, from the nose. */
  readonly hood: number;
  readonly windshield: number;
  readonly roof: number;
  readonly rearGlass: number;
  /** The front edge of each seat row. */
  readonly seats: readonly [front: number, ...rest: number[]];
  readonly cargo: Span;
  /** A pickup's open bed, around its cargo area. */
  readonly bed?: Span;
  /** The radius of the tail's corners. */
  readonly corner: number;
}

/** The centerline of every drawing. */
export const CENTER_X = 200;
/** From the body's side to the cabin's inner wall. */
export const WALL = 21;
export const SEAT_LENGTH = 88;

export const BODY_SPECS: Readonly<Record<BodyType, BodySpec>> = {
  sedan: { length: 850, halfWidth: 156, hood: 222, windshield: 318, roof: 600, rearGlass: 690, seats: [345, 500], cargo: [640, 800], corner: 70 },
  suv: { length: 830, halfWidth: 160, hood: 196, windshield: 276, roof: 760, rearGlass: 796, seats: [306, 462], cargo: [590, 742], corner: 48 },
  pickup: { length: 950, halfWidth: 160, hood: 212, windshield: 288, roof: 560, rearGlass: 578, seats: [314, 452], cargo: [620, 890], bed: [604, 908], corner: 26 },
  minivan: { length: 870, halfWidth: 164, hood: 140, windshield: 240, roof: 800, rearGlass: 834, seats: [272, 424, 568], cargo: [672, 788], corner: 44 },
  cargo_van: { length: 960, halfWidth: 162, hood: 112, windshield: 206, roof: 912, rearGlass: 926, seats: [238], cargo: [380, 890], corner: 24 },
};

/** Where the rear wheels start, from the tail. */
const REAR_WHEEL: Readonly<Partial<Record<BodyType, number>>> = { pickup: 268, cargo_van: 270 };
const DEFAULT_REAR_WHEEL = 232;
export const WHEEL = { width: 30, length: 92, frontY: 92, radius: 11 } as const;

export function rearWheelY(bodyType: BodyType): number {
  return BODY_SPECS[bodyType].length - (REAR_WHEEL[bodyType] ?? DEFAULT_REAR_WHEEL);
}

/** The body's outline, nose at the top, narrowing a little at both ends. */
export function bodyPath({ length: end, halfWidth, corner }: BodySpec): string {
  const left = CENTER_X - halfWidth;
  const right = CENTER_X + halfWidth;
  const shoulder = halfWidth * 0.72;
  return [
    `M${left} 104C${left} 46 ${CENTER_X - shoulder} 12 ${CENTER_X} 12S${right} 46 ${right} 104`,
    `C${right + 7} ${end * 0.4} ${right + 7} ${end * 0.6} ${right} ${end - corner - 10}`,
    `Q${right - 2} ${end} ${right - corner} ${end}H${left + corner}`,
    `Q${left + 2} ${end} ${left} ${end - corner - 10}`,
    `C${left - 7} ${end * 0.6} ${left - 7} ${end * 0.4} ${left} 104Z`,
  ].join("");
}

export interface SeatRow {
  readonly y: number;
  readonly length: number;
  /** Separate seats, or one bench. */
  readonly seats: ReadonlyArray<{ readonly x: number; readonly w: number }>;
  readonly isBench: boolean;
}

/** The front row and a minivan's second row are pairs of seats; every other row is a bench. */
export function seatRows(bodyType: BodyType): SeatRow[] {
  const { halfWidth, seats } = BODY_SPECS[bodyType];
  const inner = halfWidth - WALL;
  return seats.map((y, row) => {
    if (row === 0) return { y, length: SEAT_LENGTH, isBench: false, seats: [{ x: CENTER_X - inner + 10, w: 92 }, { x: CENTER_X + inner - 102, w: 92 }] };
    if (row === 1 && seats.length > 2) return { y, length: 84, isBench: false, seats: [{ x: CENTER_X - inner + 10, w: 96 }, { x: CENTER_X + inner - 106, w: 96 }] };
    return { y, length: 84, isBench: true, seats: [{ x: CENTER_X - inner + 6, w: inner * 2 - 12 }] };
  });
}
