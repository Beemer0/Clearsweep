import type { KeyboardEvent } from "react";
import { BADGE_RADIUS, DRAW_ORDER, HV_LABEL_FONT_SIZE, LABEL_FONT_SIZE, MARKER_SIZE, type DiagramLayout, type HighVoltageBand, type LabelPlacement } from "@/lib/diagram";
import { HAZARDS, type HazardTone } from "@/lib/hazards";
import { ZONE_DIAGRAM_LABELS, countLabel } from "@/lib/labels";
import type { SafetyHazard, ZoneId } from "@/schemas/enums";
import { rectProps } from "./BodySilhouette";

/** The parts both schematics draw: VehicleDiagram (zone counts) and PinnedSchematic (numbered pins). */

/** The hazard marker's glyph is drawn on a 24-unit grid. */
const GLYPH_GRID = 24;
export const DIMMED_OPACITY = 0.5;

export interface LayerProps {
  readonly layout: DiagramLayout;
  readonly counts: Readonly<Record<ZoneId, number>>;
  /** Each zone's most severe hazard among the cards shown (null: no cards). */
  readonly topHazards: Readonly<Record<ZoneId, SafetyHazard | null>>;
  readonly labels: Readonly<Record<ZoneId, string>>;
  readonly activeZone: ZoneId | null;
}

export const isDimmed = (zone: ZoneId, activeZone: ZoneId | null) => activeZone !== null && activeZone !== zone;

/** The zone's name always contains its visible schematic label (WCAG 2.5.3, label in name). */
function zoneTitle(zone: ZoneId, label: string): string {
  const visible = ZONE_DIAGRAM_LABELS[zone];
  return label.toLowerCase().includes(visible.toLowerCase()) ? label : `${visible} (${label})`;
}

function zoneName(title: string, count: number, hazard: SafetyHazard | null): string {
  const base = `${title}: ${countLabel(count, "inspection area")}`;
  if (hazard === null) return base;
  return hazard === "none_noted" ? `${base}. ${HAZARDS.none_noted.label}` : `${base}. Most severe hazard: ${HAZARDS[hazard].label}`;
}

/** Solid triangle for danger, outline for caution: shape, not only color, carries the meaning (and prints). */
export function HazardMarker({ x, y, tone }: { readonly x: number; readonly y: number; readonly tone: HazardTone }) {
  if (tone === "none") return null;
  const solid = tone === "danger";
  return (
    <g transform={`translate(${x} ${y}) scale(${MARKER_SIZE / GLYPH_GRID})`} data-hazard-tone={tone}>
      <path d="M12 2 1.5 21.5h21L12 2Z" className={solid ? "fill-danger stroke-bg" : "fill-bg stroke-warn"} strokeWidth={2} strokeLinejoin="round" />
      <path d="M12 9v6M12 18.2v.3" className={solid ? "stroke-bg" : "stroke-warn"} strokeWidth={2.6} strokeLinecap="round" />
    </g>
  );
}

/** Bold schematic text with a background-colored halo, legible over shapes, hatching and print. */
export function HaloText({ place, fontSize = LABEL_FONT_SIZE, children }: { readonly place: LabelPlacement; readonly fontSize?: number; readonly children: string }) {
  return (
    <text
      x={place.x}
      y={place.y}
      textAnchor={place.anchor}
      dominantBaseline="central"
      className="fill-ink stroke-bg"
      strokeWidth={8}
      strokeLinejoin="round"
      paintOrder="stroke"
      fontSize={fontSize}
      fontWeight={700}
    >
      {children}
    </text>
  );
}

/** The high-voltage band's hatching. */
export function HighVoltageHatch() {
  return (
    <defs>
      <pattern id="hv-hatch" width="24" height="24" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
        <rect width="24" height="24" className="fill-warn-bg" />
        <rect width="10" height="24" className="fill-warn" />
      </pattern>
    </defs>
  );
}

/** The hatched battery band and its "HV" label, above the zone shapes and below the badges. */
export function HighVoltageLayer({ highVoltage }: { readonly highVoltage: HighVoltageBand }) {
  return (
    <g data-layer="high-voltage" aria-hidden="true" pointerEvents="none">
      <rect {...rectProps(highVoltage.band)} fill="url(#hv-hatch)" opacity={0.85} />
      <HaloText place={highVoltage.label} fontSize={HV_LABEL_FONT_SIZE}>
        HV
      </HaloText>
    </g>
  );
}

/**
 * One keyboard-operable button per zone: its shapes, plus an invisible circle where its badge is
 * drawn, so a click anywhere on a badge selects that badge's zone.
 */
export function ZoneButtons({ layout, counts, topHazards, labels, activeZone, onToggle }: LayerProps & { readonly onToggle: (zone: ZoneId) => void }) {
  const onKeyDown = (zone: ZoneId) => (event: KeyboardEvent<SVGGElement>) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    onToggle(zone);
  };
  return (
    <g data-layer="zones">
      {DRAW_ORDER.map((zone) => {
        const active = activeZone === zone;
        const badge = layout.badges[zone];
        return (
          <g
            key={zone}
            role="button"
            tabIndex={0}
            aria-pressed={active}
            aria-label={zoneName(zoneTitle(zone, labels[zone]), counts[zone], topHazards[zone])}
            onClick={() => onToggle(zone)}
            onKeyDown={onKeyDown(zone)}
            className="zone-button cursor-pointer outline-none"
            opacity={isDimmed(zone, activeZone) ? DIMMED_OPACITY : 1}
          >
            {layout.zones[zone].map((rect, index) => (
              <rect
                key={index}
                {...rectProps(rect)}
                className={active ? "fill-zone-active stroke-ink" : "fill-zone stroke-line hover:stroke-accent"}
                strokeWidth={active ? 8 : 4}
                fillOpacity={active ? 0.55 : 1}
              />
            ))}
            <circle cx={badge.x} cy={badge.y} r={BADGE_RADIUS} fill="transparent" />
          </g>
        );
      })}
    </g>
  );
}
