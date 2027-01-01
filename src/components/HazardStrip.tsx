import type { HazardLine } from "@/lib/hazards";
import { CardIcon } from "./card-icons";

const STRIP_CLASS: Readonly<Record<HazardLine["kind"], string>> = {
  voltage: "bg-warn-bg text-warn-ink",
  alert: "bg-danger-bg text-danger-ink",
};

const ICON_CLASS: Readonly<Record<HazardLine["kind"], string>> = { voltage: "text-warn", alert: "text-danger" };

/** The one warning line, first on the card. Paper has the full warnings instead (HazardBanner). */
export function HazardStrip({ line }: { readonly line: HazardLine }) {
  return (
    <p data-hazard-strip={line.kind} className={`flex items-center gap-2.5 rounded-t-[1.25rem] px-5 py-2.5 text-[0.9375rem] font-bold print:hidden lg:rounded-t-[1.375rem] lg:px-6 lg:py-3 ${STRIP_CLASS[line.kind]}`}>
      <span className={`h-[22px] w-[22px] shrink-0 ${ICON_CLASS[line.kind]}`}>
        <CardIcon name={line.kind} className="block h-full w-full" />
      </span>
      {line.text}
    </p>
  );
}
