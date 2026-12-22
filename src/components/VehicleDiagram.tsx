"use client";

import { BADGE_RADIUS, DRAW_ORDER, MARKER_OFFSET, diagramLayout } from "@/lib/diagram";
import { hazardTone } from "@/lib/hazards";
import { ZONE_DIAGRAM_LABELS } from "@/lib/labels";
import type { BodyType, SafetyHazard, ZoneId } from "@/schemas/enums";
import { rectProps } from "./BodySilhouette";
import { DIMMED_OPACITY, HaloText, HazardMarker, HighVoltageHatch, HighVoltageLayer, ZoneButtons, isDimmed, type LayerProps } from "./SchematicLayers";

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

/**
 * Zone labels and hazard markers, drawn above every zone. Decorative: each zone's name says the
 * same. Never dimmed with an unselected zone, so labels and hazards keep their full contrast.
 */
function ZoneOverlay({ layout, topHazards }: Pick<LayerProps, "layout" | "topHazards">) {
  return (
    <g data-layer="overlay" aria-hidden="true" pointerEvents="none">
      {DRAW_ORDER.map((zone) => {
        const badge = layout.badges[zone];
        const hazard = topHazards[zone];
        return (
          <g key={zone}>
            <HaloText place={layout.labels[zone]}>{ZONE_DIAGRAM_LABELS[zone]}</HaloText>
            {hazard !== null && (
              <HazardMarker x={badge.x + MARKER_OFFSET.x} y={badge.y + MARKER_OFFSET.y} tone={hazardTone([hazard])} />
            )}
          </g>
        );
      })}
    </g>
  );
}

/** Count badges, drawn above the high-voltage band. Decorative: each zone's name carries its count. */
function ZoneBadges({ layout, counts, activeZone }: Pick<LayerProps, "layout" | "counts" | "activeZone">) {
  return (
    <g data-layer="badges" aria-hidden="true" pointerEvents="none">
      {DRAW_ORDER.map((zone) => {
        const { x, y } = layout.badges[zone];
        const active = activeZone === zone;
        return (
          <g key={zone} data-zone={zone} opacity={isDimmed(zone, activeZone) ? DIMMED_OPACITY : 1}>
            <circle cx={x} cy={y} r={BADGE_RADIUS} className={active ? "fill-ink" : "fill-accent"} />
            <text x={x} y={y} textAnchor="middle" dominantBaseline="central" className={active ? "fill-bg" : "fill-accent-ink"} fontSize={30} fontWeight={700}>
              {counts[zone]}
            </text>
          </g>
        );
      })}
    </g>
  );
}

/**
 * Interactive top-down zone schematic (front at left). Each zone is a keyboard-operable button
 * with a badge counting its cards, a label and a marker for its most severe hazard; the zone
 * buttons beside it offer the same choice. Paint order: zone shapes, high-voltage band, count
 * badges, then labels and hazard markers, so the band never covers a badge.
 */
export function VehicleDiagram({ bodyType, highVoltage = false, counts, topHazards, labels, activeZone, onSelect }: Props) {
  const layout = diagramLayout(bodyType, highVoltage);
  const onToggle = (zone: ZoneId) => onSelect(activeZone === zone ? null : zone);

  return (
    <figure className="print-diagram">
      <svg
        viewBox={`0 0 ${layout.width} ${layout.height}`}
        className="h-auto w-full select-none"
        role="group"
        aria-label="Zone schematic, not to scale. Front of the vehicle at left."
      >
        <HighVoltageHatch />
        <rect {...rectProps(layout.outline)} className="fill-raised stroke-line" strokeWidth={6} />
        <ZoneButtons layout={layout} counts={counts} topHazards={topHazards} labels={labels} activeZone={activeZone} onToggle={onToggle} />
        {layout.highVoltage && <HighVoltageLayer highVoltage={layout.highVoltage} />}
        <ZoneBadges layout={layout} counts={counts} activeZone={activeZone} />
        <ZoneOverlay layout={layout} topHazards={topHazards} />
      </svg>
      <figcaption className="mt-1 text-sm text-muted">
        Schematic — not to scale. Front of vehicle at left. Number: inspection areas in the zone. Solid triangle: high-voltage, airbag
        or fuel hazard. Outline triangle: caution.{highVoltage ? " Hatched band: typical high-voltage battery area." : ""}
      </figcaption>
    </figure>
  );
}
