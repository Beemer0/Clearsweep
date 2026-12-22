import { ZONE_IDS, type BodyType, type ZoneId } from "@/schemas/enums";

/**
 * Geometry for the top-down zone schematic (front of the vehicle on the left).
 * Every body type yields exactly one clickable group per zone. Not to scale.
 */

export interface Rect {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly rx?: number;
}

export interface Point {
  readonly x: number;
  readonly y: number;
}

/** Where a zone's label is centered, and which side of that point the text extends from. */
export interface LabelPlacement extends Point {
  readonly anchor: "middle" | "end";
}

/** The decorative high-voltage battery band and where its "HV" label goes. */
export interface HighVoltageBand {
  readonly band: Rect;
  readonly label: LabelPlacement;
}

export interface DiagramLayout {
  readonly width: number;
  readonly height: number;
  readonly outline: Rect;
  readonly zones: Readonly<Record<ZoneId, readonly Rect[]>>;
  readonly badges: Readonly<Record<ZoneId, Point>>;
  /** Zone labels: below the badge inside large zones, outside the body for the door strips and underbody. */
  readonly labels: Readonly<Record<ZoneId, LabelPlacement>>;
  /** High-voltage battery band, drawn for the EV/Hybrid overlay (decorative). */
  readonly highVoltage: HighVoltageBand | null;
}

interface BodySpec {
  /** Fractions of the length between the bumpers. */
  readonly hood: number;
  readonly dash: number;
  readonly cabin: number;
  readonly gap: number;
  readonly cargo: number;
  readonly width: number;
}

export const DIAGRAM_WIDTH = 1000;
export const DIAGRAM_HEIGHT = 460;
/** Count badges, labels and hazard markers: shared by the schematic and its overlap tests. */
export const BADGE_RADIUS = 30;
export const LABEL_FONT_SIZE = 26;
/** Smaller than zone labels so "HV" fits the band's strip above the cabin badge with room to spare. */
export const HV_LABEL_FONT_SIZE = 22;
/** The hazard marker sits on the badge's upper-right rim, clear of the count and of neighboring badges. */
export const MARKER_SIZE = 40;
export const MARKER_OFFSET = { x: 14, y: -52 } as const;
const BODY_START = 60;
const BODY_LENGTH = 880;
const BUMPER = 40;
const STRIP_SHARE = 0.2;
const WHEEL = { w: 130, h: 46 };
/** Label centers: below a badge, above the body (doors), and below the body at the rear (underbody). */
const LABEL_BELOW_BADGE = 52;
const LABEL_OUTSIDE_BODY = 32;
const LABEL_EDGE_MARGIN = 10;
/** The center console's share of the cabin length, at most. */
const CONSOLE_SHARE = 0.45;
/**
 * The console belongs to the dash zone, drawn above the cabin: it ends this far short of the
 * cabin badge (beyond any outline stroke), so a click anywhere on that badge selects Cabin.
 */
const CONSOLE_BADGE_GAP = 6;

/**
 * Every zone stays 154 units or wider, 44 px on a 320 px phone (PIN_TARGET in pins.ts): hood and
 * cargo shares of 0.1925 or more, and an instrument panel that reaches it together with its console.
 */
const SPECS: Readonly<Record<BodyType, BodySpec>> = {
  sedan: { hood: 0.26, dash: 0.08, cabin: 0.38, gap: 0, cargo: 0.28, width: 300 },
  suv: { hood: 0.22, dash: 0.08, cabin: 0.44, gap: 0, cargo: 0.26, width: 330 },
  pickup: { hood: 0.22, dash: 0.09, cabin: 0.3, gap: 0.03, cargo: 0.36, width: 330 },
  minivan: { hood: 0.195, dash: 0.09, cabin: 0.505, gap: 0, cargo: 0.21, width: 340 },
  cargo_van: { hood: 0.195, dash: 0.11, cabin: 0.26, gap: 0, cargo: 0.435, width: 350 },
};

const center = (rect: Rect): Point => ({ x: rect.x + rect.w / 2, y: rect.y + rect.h / 2 });

/**
 * The battery band spans most of the cabin floor. Its "HV" label sits in the band's strip above
 * the cabin badge and ends at the badge's center: clear of the badge, of the badge's hazard
 * marker (upper right) and label (below), and of the dash badge's marker.
 */
function highVoltageBand(cabin: Rect, cabinBadge: Point, spec: BodySpec, top: number): HighVoltageBand {
  const band: Rect = { x: cabin.x + 12, y: top + spec.width * 0.3, w: cabin.w * 0.85, h: spec.width * 0.4, rx: 10 };
  const label: LabelPlacement = { x: cabinBadge.x, y: (band.y + cabinBadge.y - BADGE_RADIUS) / 2, anchor: "end" };
  return { band, label };
}

function wheels(spec: BodySpec, top: number, inner: number, start: number): Rect[] {
  const frontAxle = start + inner * spec.hood * 0.55;
  const rearAxle = start + inner * (spec.hood + spec.dash + spec.cabin + spec.gap + spec.cargo * 0.45);
  return [frontAxle, rearAxle].flatMap((axle) => [
    { x: axle - WHEEL.w / 2, y: top - WHEEL.h / 2, w: WHEEL.w, h: WHEEL.h, rx: 14 },
    { x: axle - WHEEL.w / 2, y: top + spec.width - WHEEL.h / 2, w: WHEEL.w, h: WHEEL.h, rx: 14 },
  ]);
}

export function diagramLayout(bodyType: BodyType, highVoltage = false): DiagramLayout {
  const spec = SPECS[bodyType];
  const top = (DIAGRAM_HEIGHT - spec.width) / 2;
  const inner = BODY_LENGTH - 2 * BUMPER;
  const start = BODY_START + BUMPER;
  const strip = spec.width * STRIP_SHARE;
  const len = (share: number) => inner * share;
  const dashX = start + len(spec.hood);
  const cabinX = dashX + len(spec.dash);
  const cargoX = cabinX + len(spec.cabin) + len(spec.gap);
  const engine: Rect = { x: start, y: top, w: len(spec.hood), h: spec.width, rx: 18 };
  const dash: Rect = { x: dashX, y: top + strip, w: len(spec.dash), h: spec.width - 2 * strip };
  const consoleLength = Math.min(len(spec.cabin) * CONSOLE_SHARE, len(spec.cabin) / 2 - BADGE_RADIUS - CONSOLE_BADGE_GAP);
  const console: Rect = { x: cabinX, y: top + spec.width * 0.42, w: consoleLength, h: spec.width * 0.16, rx: 8 };
  const cabin: Rect = { x: cabinX, y: top + strip, w: len(spec.cabin), h: spec.width - 2 * strip };
  const doorLength = len(spec.dash) + len(spec.cabin);
  const doorsTop: Rect = { x: dashX, y: top, w: doorLength, h: strip };
  const doorsBottom: Rect = { x: dashX, y: top + spec.width - strip, w: doorLength, h: strip };
  const cargo: Rect = { x: cargoX, y: top, w: len(spec.cargo), h: spec.width, rx: 18 };
  const frontBumper: Rect = { x: BODY_START, y: top + 10, w: BUMPER, h: spec.width - 20, rx: 16 };
  const rearBumper: Rect = { x: BODY_START + BODY_LENGTH - BUMPER, y: top + 10, w: BUMPER, h: spec.width - 20, rx: 16 };
  const zones: Record<ZoneId, Rect[]> = {
    engine_bay_firewall: [engine],
    cabin_seats_floor: [cabin],
    dash_console: [dash, console],
    doors_pillars_rockers: [doorsTop, doorsBottom],
    cargo_trunk_quarters: [cargo],
    undercarriage_bumpers: [frontBumper, rearBumper, ...wheels(spec, top, inner, start)],
  };
  const badges = Object.fromEntries(
    ZONE_IDS.map((zone) => [zone, zone === "undercarriage_bumpers" ? center(rearBumper) : center(zones[zone][0] ?? engine)]),
  ) as Record<ZoneId, Point>;
  const below = (point: Point): LabelPlacement => ({ x: point.x, y: point.y + LABEL_BELOW_BADGE, anchor: "middle" });
  const labels: Record<ZoneId, LabelPlacement> = {
    engine_bay_firewall: below(badges.engine_bay_firewall),
    dash_console: below(badges.dash_console),
    cabin_seats_floor: below(badges.cabin_seats_floor),
    cargo_trunk_quarters: below(badges.cargo_trunk_quarters),
    doors_pillars_rockers: { x: badges.doors_pillars_rockers.x, y: top - LABEL_OUTSIDE_BODY, anchor: "middle" },
    undercarriage_bumpers: { x: DIAGRAM_WIDTH - LABEL_EDGE_MARGIN, y: top + spec.width + LABEL_OUTSIDE_BODY + 4, anchor: "end" },
  };
  return {
    width: DIAGRAM_WIDTH,
    height: DIAGRAM_HEIGHT,
    outline: { x: BODY_START, y: top, w: BODY_LENGTH, h: spec.width, rx: 44 },
    zones,
    badges,
    labels,
    highVoltage: highVoltage ? highVoltageBand(cabin, badges.cabin_seats_floor, spec, top) : null,
  };
}

/** Order in which zone groups are drawn: later groups sit on top and win clicks. */
export const DRAW_ORDER: readonly ZoneId[] = [
  "engine_bay_firewall",
  "cabin_seats_floor",
  "cargo_trunk_quarters",
  "dash_console",
  "doors_pillars_rockers",
  "undercarriage_bumpers",
];
