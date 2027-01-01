import type { KeyboardEvent, MouseEvent } from "react";
import { hazardLine, type HazardLine } from "@/lib/hazards";
import type { Spot, SpotLayout } from "@/lib/spots";
import { ZONE_IDS, type BaselineId, type BodyType } from "@/schemas/enums";
import { CarDrawing } from "./CarDrawing";
import { CardIcon } from "./card-icons";
import { isKeyboardClick, isPlainClick } from "./plain-click";
import type { StepDirection } from "./SpotCard";

interface StageProps {
  readonly layout: SpotLayout;
  readonly bodyType: BodyType;
  /** Which color to paint the vehicle. */
  readonly paint: BaselineId;
  readonly selectedId: string | null;
  /** Spots the powertrain choice takes off the screen. Paper keeps them. */
  readonly hiddenIds: ReadonlySet<string>;
  readonly onChoose: (id: string, byKeyboard?: boolean) => void;
  /** Goes to the spot before or after the chosen one. Absent when there is no other. */
  readonly onStep: ((direction: StepDirection) => void) | undefined;
}

const LINE_DOT_RADIUS = 5;

/** The keys that do what the arrows on a card do. */
const STEP_KEYS: ReadonlyMap<string, StepDirection> = new Map([["[", "previous"], ["]", "next"]]);

/** Listens on the list of names, never on the page: WCAG 2.1.4 allows such keys only where the focus is on what they work. */
function stepOnKey(event: KeyboardEvent, onStep: (direction: StepDirection) => void): void {
  const direction = STEP_KEYS.get(event.key);
  if (direction === undefined || event.metaKey || event.ctrlKey || event.altKey) return;
  event.preventDefault();
  // Held down it would rewrite the address many times a second, which Safari stops with an error.
  if (!event.repeat) onStep(direction);
}

const hazardOf = ({ entry }: Spot) => hazardLine(entry.safetyHazards, entry.accessLevel);
const spotArea = ({ boxes }: Spot) => boxes.reduce((sum, { w, h }) => sum + w * h, 0);

/** The spot's name: a link to its card, so it works before the page's script does. */
function SpotName({ spot, hazard, selected, onChoose }: { readonly spot: Spot; readonly hazard: HazardLine | null; readonly selected: boolean; readonly onChoose: (id: string, byKeyboard?: boolean) => void }) {
  const { entry, number } = spot;
  const choose = (event: MouseEvent) => {
    if (!isPlainClick(event)) return;
    event.preventDefault();
    onChoose(entry.id, isKeyboardClick(event));
  };
  return (
    <a href={`#${entry.id}`} id={`name-${entry.id}`} data-kind={hazard?.kind} aria-current={selected ? "true" : undefined} onClick={choose} className="spot-name">
      <span>
        <span className="hidden print:inline">{number}. </span>
        {entry.pin.label}
      </span>
      {hazard !== null && (
        <span className={`spot-mark mark-${hazard.kind}`}>
          <CardIcon name={hazard.kind} className="block h-full w-full" />
          <span className="sr-only">, {hazard.names}</span>
        </span>
      )}
    </a>
  );
}

/** A spot's shapes with the line to its name. Pressing them is a shortcut for the name, which is the control. */
function SpotShape({ spot, hazard, selected, isHidden, onChoose }: { readonly spot: Spot; readonly hazard: HazardLine | null; readonly selected: boolean; readonly isHidden: boolean; readonly onChoose: (id: string, byKeyboard?: boolean) => void }) {
  const [start, turn, end] = spot.line;
  return (
    <g
      data-kind={hazard?.kind}
      data-current={selected ? "" : undefined}
      onClick={() => onChoose(spot.entry.id)}
      className={`spot ${isHidden ? "hidden print:inline" : ""}`}
    >
      {spot.boxes.map(({ x, y, w, h, rx }) => (
        <rect key={`${x}-${y}`} x={x} y={y} width={w} height={h} rx={rx} data-side-unknown={spot.sideStated ? undefined : ""} className="spot-shape" />
      ))}
      <path d={`M${start.x} ${start.y}H${turn.x}L${end.x} ${end.y}`} className="spot-line" />
      <circle cx={end.x} cy={end.y} r={LINE_DOT_RADIUS} className="spot-dot" />
    </g>
  );
}

/** The vehicle from above with its spots marked, and their names at both sides. */
export function SpotStage({ layout: { spots, view }, bodyType, paint, selectedId, hiddenIds, onChoose, onStep }: StageProps) {
  const names = (side: Spot["labelSide"]) => (
    // role="list": Safari drops list semantics when list-style is none.
    <ul role="list" data-side={side} className="spot-names">
      {spots
        .filter(({ labelSide }) => labelSide === side)
        .map((spot) => (
          <li key={spot.entry.id} className={`row-start-${spot.row} ${hiddenIds.has(spot.entry.id) ? "hidden print:block" : ""}`}>
            <SpotName spot={spot} hazard={hazardOf(spot)} selected={spot.entry.id === selectedId} onChoose={onChoose} />
          </li>
        ))}
    </ul>
  );
  return (
    <nav
      aria-label="Spots on the drawing"
      aria-keyshortcuts={onStep && [...STEP_KEYS.keys()].join(" ")}
      onKeyDown={onStep && ((event) => stepOnKey(event, onStep))}
      className="spot-stage"
    >
      {names("left")}
      <svg viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`} aria-hidden="true" className={`spot-drawing paint-${paint}`}>
        <CarDrawing bodyType={bodyType} />
        {ZONE_IDS.map((zone) => (
          <g key={zone} data-zone={zone}>
            {spots
              .filter(({ entry }) => entry.zone === zone)
              .sort((a, b) => spotArea(b) - spotArea(a))
              .map((spot) => (
                <SpotShape
                  key={spot.entry.id}
                  spot={spot}
                  hazard={hazardOf(spot)}
                  selected={spot.entry.id === selectedId}
                  isHidden={hiddenIds.has(spot.entry.id)}
                  onChoose={onChoose}
                />
              ))}
          </g>
        ))}
      </svg>
      {names("right")}
    </nav>
  );
}
