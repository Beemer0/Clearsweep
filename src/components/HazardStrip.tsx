import type { HazardLine } from "@/lib/hazards";

const STRIP_CLASS: Readonly<Record<HazardLine["kind"], string>> = {
  voltage: "bg-warn-bg text-warn-ink",
  alert: "bg-danger-bg text-danger-ink",
};

const ICON_CLASS: Readonly<Record<HazardLine["kind"], string>> = { voltage: "text-warn", alert: "text-danger" };

/** A bolt for high voltage and hot parts, a triangle for airbags and fuel. */
export function HazardMark({ kind }: { readonly kind: HazardLine["kind"] }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="block h-full w-full">
      {kind === "voltage" ? (
        <path d="M14 1.5 4 13.5h6.5L8.5 22.5 20 9.5h-7Z" fill="currentColor" />
      ) : (
        <>
          <path d="M12 2 1 21.5h22Z" fill="currentColor" />
          <path d="M12 9v6M12 18v.4" className="stroke-surface" strokeWidth={2.8} strokeLinecap="round" />
        </>
      )}
    </svg>
  );
}

/** The one warning line, first on the card. Paper has the full warnings instead (HazardBanner). */
export function HazardStrip({ line }: { readonly line: HazardLine }) {
  return (
    <p data-hazard-strip={line.kind} className={`flex items-center gap-2.5 rounded-t-[1.25rem] px-5 py-2.5 text-[0.9375rem] font-bold print:hidden lg:rounded-t-[1.375rem] lg:px-6 lg:py-3 ${STRIP_CLASS[line.kind]}`}>
      <span className={`h-[22px] w-[22px] shrink-0 ${ICON_CLASS[line.kind]}`}>
        <HazardMark kind={line.kind} />
      </span>
      {line.text}
    </p>
  );
}
