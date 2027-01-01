import { HAZARDS, hazardTone, orderHazards } from "@/lib/hazards";
import type { SafetyHazard } from "@/schemas/enums";
import { CardIcon } from "./card-icons";

const TONE_CLASS = {
  danger: "border-danger bg-danger-bg text-danger-ink",
  warning: "border-warn bg-warn-bg text-warn-ink",
  none: "border-line bg-raised text-muted",
} as const;

const TONE_TITLE = { danger: "Safety hazard", warning: "Caution", none: "No hazard documented" } as const;

/** Always the first thing on a printed card: every hazard, most severe first, with its standard caution. */
export function HazardBanner({ hazards, note }: { readonly hazards: readonly SafetyHazard[]; readonly note?: string }) {
  const tone = hazardTone(hazards);
  return (
    <div className={`border-b-2 px-4 py-3 ${TONE_CLASS[tone]}`}>
      <p className="flex items-center gap-2 font-bold uppercase tracking-wide">
        <CardIcon name={tone === "none" ? "no-hazard" : "hazard"} className="h-6 w-6 shrink-0" />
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
