"use client";

import type { KeyboardEvent } from "react";
import { DRAW_ORDER, diagramLayout } from "@/lib/diagram";
import { countLabel } from "@/lib/labels";
import type { BodyType, ZoneId } from "@/schemas/enums";
import { rectProps } from "./BodySilhouette";

interface Props {
  readonly bodyType: BodyType;
  readonly highVoltage?: boolean;
  readonly counts: Readonly<Record<ZoneId, number>>;
  readonly labels: Readonly<Record<ZoneId, string>>;
  readonly activeZone: ZoneId | null;
  readonly onSelect: (zone: ZoneId | null) => void;
}

const BADGE_RADIUS = 30;

/**
 * Interactive top-down zone schematic (front at left). Each zone is a keyboard-operable
 * button with a badge counting its cards; the zone buttons beside it offer the same choice.
 */
export function VehicleDiagram({ bodyType, highVoltage = false, counts, labels, activeZone, onSelect }: Props) {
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
          const dimmed = activeZone !== null && !active;
          const badge = layout.badges[zone];
          return (
            <g
              key={zone}
              role="button"
              tabIndex={0}
              aria-pressed={active}
              aria-label={`${labels[zone]}: ${countLabel(counts[zone], "inspection area")}`}
              onClick={() => toggle(zone)}
              onKeyDown={onKeyDown(zone)}
              className="zone-button cursor-pointer outline-none"
              opacity={dimmed ? 0.5 : 1}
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
              <text
                x={badge.x}
                y={badge.y}
                textAnchor="middle"
                dominantBaseline="central"
                className={active ? "fill-bg" : "fill-accent-ink"}
                fontSize={30}
                fontWeight={700}
              >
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
      </svg>
      <figcaption className="mt-1 text-sm text-muted">
        Schematic — not to scale. Front of vehicle at left.{highVoltage ? " Hatched band: typical high-voltage battery area." : ""}
      </figcaption>
    </figure>
  );
}
