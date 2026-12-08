import Link from "next/link";
import { BODY_TYPE_LABELS } from "@/lib/labels";
import { baselineHref } from "@/lib/routes";

/** The no-profile reminder from docs/PRD.md §8: a model without a profile may still be a hybrid or EV. */
export function EvHybridReminder({ className = "" }: { readonly className?: string }) {
  const guide = `${BODY_TYPE_LABELS.ev_hybrid} guide`;
  return (
    <div className={className}>
      <p>If you see orange high-voltage cables or EV/hybrid badging, also use the {guide}.</p>
      <Link href={baselineHref("ev_hybrid")} className="inline-flex min-h-11 items-center font-semibold underline">
        Open the {guide}
      </Link>
    </div>
  );
}
