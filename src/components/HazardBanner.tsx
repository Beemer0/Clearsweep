import { HAZARDS, hazardTone, orderHazards } from "@/lib/hazards";
import type { SafetyHazard } from "@/schemas/enums";

const TONE_CLASS = {
  danger: "border-danger bg-danger-bg text-danger-ink",
  warning: "border-warn bg-warn-bg text-warn-ink",
  none: "border-line bg-raised text-muted",
} as const;

const TONE_TITLE = { danger: "Safety hazard", warning: "Caution", none: "No hazard documented" } as const;

interface HazardIconProps {
  readonly tone: keyof typeof TONE_CLASS;
  readonly className?: string;
  /** Filled, like the schematic's danger marker. */
  readonly solid?: boolean;
}

/** A triangle for a hazard, a circle for none documented. */
export function HazardIcon({ tone, className = "h-6 w-6", solid = false }: HazardIconProps) {
  if (tone === "none") {
    return (
      <svg viewBox="0 0 24 24" className={`shrink-0 ${className}`} aria-hidden="true">
        <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="2.5" />
        <path d="M12 7v6M12 16.5v.5" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" className={`shrink-0 ${className}`} aria-hidden="true">
      <path d="M12 3 2 21h20L12 3Z" fill={solid ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2.5" strokeLinejoin="round" />
      <path d="M12 10v5M12 18v.5" className={solid ? "stroke-bg" : "stroke-current"} strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
}

/** Always the first thing on a card: every hazard, most severe first, with its standard caution. */
export function HazardBanner({ hazards, note }: { readonly hazards: readonly SafetyHazard[]; readonly note?: string }) {
  const tone = hazardTone(hazards);
  return (
    <div className={`border-b-2 px-4 py-3 ${TONE_CLASS[tone]}`}>
      <p className="flex items-center gap-2 font-bold uppercase tracking-wide">
        <HazardIcon tone={tone} />
        {TONE_TITLE[tone]}
      </p>
      <ul className="mt-2 space-y-1">
        {orderHazards(hazards).map((hazard) => (
          <li key={hazard}>
            <span className="font-bold">{HAZARDS[hazard].label}:</span> {HAZARDS[hazard].caution}
          </li>
        ))}
      </ul>
      {note !== undefined && <p className="mt-2 font-semibold">{note}</p>}
    </div>
  );
}
