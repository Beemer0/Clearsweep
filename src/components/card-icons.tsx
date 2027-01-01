/**
 * The icons that every card and name repeats. A page with 20 spots shows about a hundred of them, so
 * each is drawn once, in <CardIconSymbols>, and every <CardIcon> points to it.
 */

const LINE = { fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round" } as const;
const THICK_LINE = { ...LINE, strokeWidth: 2.5 } as const;

const DRAWINGS = {
  up: <path d="m6 15 6-6 6 6" {...LINE} />,
  down: <path d="m6 9 6 6 6-6" {...LINE} />,
  link: <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" {...LINE} />,
  check: <path d="m5 12.5 4.5 4.5L19 7.5" {...LINE} />,
  /** High voltage and hot parts, on the drawing and the warning line. */
  voltage: <path d="M14 1.5 4 13.5h6.5L8.5 22.5 20 9.5h-7Z" fill="currentColor" />,
  /** Airbags and fuel, on the drawing and the warning line. */
  alert: (
    <>
      <path d="M12 2 1 21.5h22Z" fill="currentColor" />
      <path d="M12 9v6M12 18v.4" className="stroke-surface" strokeWidth={2.8} strokeLinecap="round" />
    </>
  ),
  /** At the top of a printed card with a hazard. */
  hazard: (
    <>
      <path d="M12 3 2 21h20L12 3Z" {...THICK_LINE} strokeLinecap="butt" />
      <path d="M12 10v5M12 18v.5" {...THICK_LINE} />
    </>
  ),
  /** At the top of a printed card with none documented. */
  "no-hazard": (
    <>
      <circle cx="12" cy="12" r="9" {...THICK_LINE} />
      <path d="M12 7v6M12 16.5v.5" {...THICK_LINE} />
    </>
  ),
} as const;

export type CardIconName = keyof typeof DRAWINGS;

export const CARD_ICONS = Object.keys(DRAWINGS) as readonly CardIconName[];

/** An icon on a card's button. */
export const BUTTON_ICON_CLASS = "h-[22px] w-[22px] shrink-0";

const symbolId = (name: CardIconName) => `icon-${name}`;

/** Every drawing once. <SpotExplorer> brings it, so each page with cards has one. */
export function CardIconSymbols() {
  return (
    // Not display: none, which would take the drawings away from the copies.
    <svg width="0" height="0" className="absolute" aria-hidden="true">
      {CARD_ICONS.map((name) => (
        <symbol key={name} id={symbolId(name)} viewBox="0 0 24 24">
          {DRAWINGS[name]}
        </symbol>
      ))}
    </svg>
  );
}

/** One icon, in the color of the text around it. Decoration: what it stands on carries the name. */
export function CardIcon({ name, className }: { readonly name: CardIconName; readonly className: string }) {
  return (
    <svg aria-hidden="true" className={className}>
      <use href={`#${symbolId(name)}`} />
    </svg>
  );
}
