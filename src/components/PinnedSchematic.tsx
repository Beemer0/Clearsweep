"use client";

import type { MouseEvent } from "react";
import { diagramLayout } from "@/lib/diagram";
import { HAZARDS, hazardTone, orderHazards } from "@/lib/hazards";
import { ZONE_DIAGRAM_LABELS } from "@/lib/labels";
import { PIN_TARGET, pinnedViewBox, type PlacedPin, type Seats } from "@/lib/pins";
import type { BodyType, ZoneId } from "@/schemas/enums";
import { rectProps } from "./BodySilhouette";
import { HaloText, HazardMarker, HighVoltageHatch, HighVoltageLayer, ZoneButtons, type LayerProps } from "./SchematicLayers";
import { isPlainClick } from "./plain-click";

interface Props extends Omit<LayerProps, "layout"> {
  readonly bodyType: BodyType;
  /** Whether the vehicle has a high-voltage band at all, and whether the filters leave it on screen. */
  readonly highVoltage: boolean;
  readonly showHighVoltage: boolean;
  readonly pins: readonly PlacedPin[];
  /** Whether the filters leave a pin on screen. */
  readonly isShown: (pin: PlacedPin) => boolean;
  readonly seats: Seats;
  readonly onSelectZone: (zone: ZoneId | null) => void;
  /** Called on top of the pin's own #<void-id> link, which does nothing when already followed. */
  readonly onFollow: (id: string) => void;
}

const PIN_RADIUS = 46;
const SPOT_RADIUS = 13;
/** The hazard triangle on the pin's upper-right rim. */
const PIN_MARKER_OFFSET = { x: 20, y: -62 } as const;
/** The ends of the vehicle, named for orientation; the pins and seats explain what is between them. */
const NAMED_ZONES = ["engine_bay_firewall", "cargo_trunk_quarters"] as const satisfies readonly ZoneId[];
const ZONE_NAME_SIZE = 34;

/** An area's short name; its full title when it has no pin. */
export const pinLabel = (entry: PlacedPin["entry"]) => entry.pin?.label ?? entry.title;

/** What the filters take off the screen still prints, like the cards. */
const PRINT_ONLY = "hidden print:inline";

const sideStated = ({ entry }: PlacedPin) => entry.pin?.side !== "not_stated";

function pinName(pin: PlacedPin): string {
  const hazards = orderHazards(pin.entry.safetyHazards).map((hazard) => HAZARDS[hazard].shortLabel);
  return `Pin ${pin.number}: ${pinLabel(pin.entry)}. ${hazards.join(", ")}${sideStated(pin) ? "" : ". Side not stated in the source"}`;
}

function SeatOutlines({ seats }: Pick<Props, "seats">) {
  return (
    <g data-layer="seats" aria-hidden="true" pointerEvents="none" className="fill-zone stroke-line" strokeWidth={4}>
      {seats.front.map((seat) => (
        <rect key={seat.y} data-seat="front" {...rectProps(seat)} />
      ))}
      {seats.rear !== null && <rect data-seat="rear" {...rectProps(seats.rear)} />}
    </g>
  );
}

const points = (line: PlacedPin["line"]) => line.map(({ x, y }) => `${x},${y}`).join(" ");

/**
 * The lines from the pins to their spots: a filled spot where the side is known, a hollow one where
 * not. Filled spots are drawn last, so they win where two pins share a spot.
 */
function PinLines({ pins, isShown }: Pick<Props, "pins" | "isShown">) {
  const shownClass = (pin: PlacedPin) => (isShown(pin) ? undefined : PRINT_ONLY);
  return (
    <g data-layer="pin-lines" aria-hidden="true" pointerEvents="none">
      {pins.map((pin) => (
        <g key={pin.number} className={shownClass(pin)} fill="none" strokeLinejoin="round">
          <polyline points={points(pin.line)} className="stroke-bg" strokeWidth={14} />
          <polyline points={points(pin.line)} className="stroke-ink" strokeWidth={5} />
        </g>
      ))}
      {[...pins].sort((a, b) => Number(sideStated(a)) - Number(sideStated(b))).map((pin) => (
        <g key={pin.number} className={shownClass(pin)}>
          {pin.spots.map(({ x, y }) => (
            <circle key={`${x},${y}`} cx={x} cy={y} r={SPOT_RADIUS} className={`stroke-ink ${sideStated(pin) ? "fill-ink" : "fill-bg"}`} strokeWidth={5} />
          ))}
        </g>
      ))}
    </g>
  );
}

/** A numbered pin: a real #<void-id> link, so it works before the page script loads and can be copied. */
function Pin({ pin, shown, onFollow }: { readonly pin: PlacedPin; readonly shown: boolean } & Pick<Props, "onFollow">) {
  const { at, entry, number } = pin;
  const solid = sideStated(pin);
  const onClick = (event: MouseEvent) => {
    if (isPlainClick(event)) onFollow(entry.id);
  };
  return (
    <a href={`#${entry.id}`} aria-label={pinName(pin)} onClick={onClick} className={`pin-link cursor-pointer outline-none ${shown ? "" : PRINT_ONLY}`}>
      <rect x={at.x - PIN_TARGET / 2} y={at.y - PIN_TARGET / 2} width={PIN_TARGET} height={PIN_TARGET} fill="transparent" />
      <circle cx={at.x} cy={at.y} r={PIN_RADIUS} className={solid ? "fill-accent stroke-accent" : "fill-bg stroke-accent"} strokeWidth={7} strokeDasharray={solid ? undefined : "18 11"} />
      <text x={at.x} y={at.y} textAnchor="middle" dominantBaseline="central" className={solid ? "fill-accent-ink" : "fill-ink"} fontSize={50} fontWeight={700}>
        {number}
      </text>
      <HazardMarker x={at.x + PIN_MARKER_OFFSET.x} y={at.y + PIN_MARKER_OFFSET.y} tone={hazardTone(entry.safetyHazards)} />
    </a>
  );
}

/**
 * The top-down zone schematic with a numbered pin per model-specific area (front at left). Pins sit
 * above and below the vehicle, so each is a 44 px target and none covers another. The six zones stay
 * buttons that narrow the page to one zone.
 */
export function PinnedSchematic({ bodyType, highVoltage, showHighVoltage, pins, isShown, seats, onSelectZone, onFollow, ...zones }: Props) {
  const layout = diagramLayout(bodyType, highVoltage);
  const view = pinnedViewBox(bodyType, pins);
  const someUnstated = pins.some((pin) => !sideStated(pin));
  return (
    <figure className="print-diagram">
      <svg
        viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`}
        className="h-auto w-full select-none"
        role="group"
        aria-label="Zone schematic with numbered pins, not to scale. Front of the vehicle at left, passenger side at the top."
      >
        <HighVoltageHatch />
        <rect {...rectProps(layout.outline)} className="fill-raised stroke-line" strokeWidth={6} />
        <ZoneButtons layout={layout} {...zones} onToggle={(zone) => onSelectZone(zones.activeZone === zone ? null : zone)} />
        {layout.highVoltage && (
          <g className={showHighVoltage ? undefined : PRINT_ONLY}>
            <HighVoltageLayer highVoltage={layout.highVoltage} />
          </g>
        )}
        <SeatOutlines seats={seats} />
        <PinLines pins={pins} isShown={isShown} />
        <g data-layer="zone-names" aria-hidden="true" pointerEvents="none">
          {NAMED_ZONES.map((zone) => (
            <HaloText key={zone} place={layout.labels[zone]} fontSize={ZONE_NAME_SIZE}>
              {ZONE_DIAGRAM_LABELS[zone]}
            </HaloText>
          ))}
        </g>
        {pins.map((pin) => (
          <Pin key={pin.entry.id} pin={pin} shown={isShown(pin)} onFollow={onFollow} />
        ))}
      </svg>
      <figcaption className="mt-1 text-sm text-muted">
        Schematic — not to scale. Front at left, passenger side at the top.
        {someUnstated && " Dashed pin: the source does not state the side."}
        {highVoltage && <span className={showHighVoltage ? undefined : PRINT_ONLY}> Hatched: typical high-voltage area.</span>}
      </figcaption>
    </figure>
  );
}
