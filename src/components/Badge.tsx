import type { VoidOrigin } from "@/lib/labels";

/**
 * Card badge styles, shared by printed cards and the About page legend. Meaning is always in the text.
 * Browsers leave background colours off paper, so a filled badge prints as an outline.
 */
export const ORIGIN_BADGE_CLASS: Readonly<Record<VoidOrigin, string>> = {
  vehicle: "border-accent bg-accent text-accent-ink print:bg-transparent print:text-accent",
  platform: "border-accent text-accent",
  baseline: "border-line text-muted",
};

export const NEUTRAL_BADGE_CLASS = "border-line text-muted";

export function Badge({ className, children }: { readonly className: string; readonly children: string }) {
  return <span className={`rounded-md border px-2 py-0.5 text-xs font-bold uppercase tracking-wide ${className}`}>{children}</span>;
}
