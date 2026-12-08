"use client";

import type { KeyboardEvent } from "react";
import { DRAW_ORDER, diagramLayout, type DiagramLayout } from "@/lib/diagram";
import { HAZARDS, hazardTone, type HazardTone } from "@/lib/hazards";
import { ZONE_DIAGRAM_LABELS, countLabel } from "@/lib/labels";
import type { BodyType, SafetyHazard, ZoneId } from "@/schemas/enums";
import { rectProps } from "./BodySilhouette";

interface Props {
  readonly bodyType: BodyType;
  readonly highVoltage?: boolean;
  readonly counts: Readonly<Record<ZoneId, number>>;
  /** Each zone's most severe hazard among the cards shown (null: no cards). */
  readonly topHazards: Readonly<Record<ZoneId, SafetyHazard | null>>;
  readonly labels: Readonly<Record<ZoneId, string>>;
  readonly activeZone: ZoneId | null;
  readonly onSelect: (zone: ZoneId | null) => void;
}

const BADGE_RADIUS = 30;
const LABEL_FONT_SIZE = 26;
/**
 * The hazard marker sits on the badge's upper-right rim, clear of the count and of neighboring
 * badges on short-hood bodies. Its glyph is drawn on a 24-unit grid.
 */
const MARKER_SIZE = 40;
const MARKER_OFFSET = { x: 14, y: -52 } as const;
const GLYPH_GRID = 24;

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
function HazardMarker({ x, y, tone }: { readonly x: number; readonly y: number; readonly tone: HazardTone }) {
  if (tone === "none") return null;
  const solid = tone === "danger";
  return (
    <g transform={`translate(${x} ${y}) scale(${MARKER_SIZE / GLYPH_GRID})`} data-hazard-tone={tone}>
      <path d="M12 2 1.5 21.5h21L12 2Z" className={solid ? "fill-danger stroke-bg" : "fill-bg stroke-warn"} strokeWidth={2} strokeLinejoin="round" />
      <path d="M12 9v6M12 18.2v.3" className={solid ? "stroke-bg" : "stroke-warn"} strokeWidth={2.6} strokeLinecap="round" />
    </g>
  );
}

/**
 * Zone labels and hazard markers, drawn above every zone. Decorative: each zone's name says the
 * same. Never dimmed with an unselected zone, so labels and hazards keep their full contrast.
 */
function ZoneOverlay({ layout, topHazards }: Pick<Props, "topHazards"> & { readonly layout: DiagramLayout }) {
  return (
    <g aria-hidden="true" pointerEvents="none">
      {DRAW_ORDER.map((zone) => {
        const label = layout.labels[zone];
        const badge = layout.badges[zone];
        const hazard = topHazards[zone];
        return (
          <g key={zone}>
            <text
              x={label.x}
              y={label.y}
              textAnchor={label.anchor}
              dominantBaseline="central"
              className="fill-ink stroke-bg"
              strokeWidth={8}
              strokeLinejoin="round"
              paintOrder="stroke"
              fontSize={LABEL_FONT_SIZE}
              fontWeight={700}
            >
              {ZONE_DIAGRAM_LABELS[zone]}
            </text>
            {hazard !== null && (
              <HazardMarker x={badge.x + MARKER_OFFSET.x} y={badge.y + MARKER_OFFSET.y} tone={hazardTone([hazard])} />
            )}
          </g>
        );
      })}
    </g>
  );
}

/**
 * Interactive top-down zone schematic (front at left). Each zone is a keyboard-operable button
 * with a badge counting its cards, a label and a marker for its most severe hazard; the zone
 * buttons beside it offer the same choice.
 */
export function VehicleDiagram({ bodyType, highVoltage = false, counts, topHazards, labels, activeZone, onSelect }: Props) {
  const layout = diagramLayout(bodyType, highVoltage);
  const toggle = (zone: ZoneId) => onSelect(activeZone === zone ? null : zone);
  const onKeyDown = (zone: ZoneId) => (event: KeyboardEvent<SVGGElement>) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    toggle(zone);
  };

  return (
    <figure className="print-diagram">
      <svg
        viewBox={`0 0 ${layout.width} ${layout.height}`}
        className="h-auto w-full select-none"
        role="group"
        aria-label="Zone schematic, not to scale. Front of the vehicle at left."
      >
        <defs>
          <pattern id="hv-hatch" width="24" height="24" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width="24" height="24" className="fill-warn-bg" />
            <rect width="10" height="24" className="fill-warn" />
          </pattern>
        </defs>
        <rect {...rectProps(layout.outline)} className="fill-raised stroke-line" strokeWidth={6} />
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
              onClick={() => toggle(zone)}
              onKeyDown={onKeyDown(zone)}
              className="zone-button cursor-pointer outline-none"
              opacity={activeZone !== null && !active ? 0.5 : 1}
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
              <circle cx={badge.x} cy={badge.y} r={BADGE_RADIUS} className={active ? "fill-ink" : "fill-accent"} />
              <text x={badge.x} y={badge.y} textAnchor="middle" dominantBaseline="central" className={active ? "fill-bg" : "fill-accent-ink"} fontSize={30} fontWeight={700}>
                {counts[zone]}
              </text>
            </g>
          );
        })}
        {layout.highVoltage && (
          <g aria-hidden="true" pointerEvents="none">
            <rect {...rectProps(layout.highVoltage)} fill="url(#hv-hatch)" opacity={0.85} />
            <text
              x={layout.highVoltage.x + layout.highVoltage.w / 2}
              y={layout.highVoltage.y + layout.highVoltage.h / 2}
              textAnchor="middle"
              dominantBaseline="central"
              className="fill-ink"
              fontSize={30}
              fontWeight={800}
            >
              HV
            </text>
          </g>
        )}
        <ZoneOverlay layout={layout} topHazards={topHazards} />
      </svg>
      <figcaption className="mt-1 text-sm text-muted">
        Schematic — not to scale. Front of vehicle at left. Number: inspection areas in the zone. Solid triangle: high-voltage, airbag
        or fuel hazard. Outline triangle: caution.{highVoltage ? " Hatched band: typical high-voltage battery area." : ""}
      </figcaption>
    </figure>
  );
}
