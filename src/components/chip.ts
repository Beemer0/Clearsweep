/** Toggle chips (filters): at least 44 px tall; the pressed state is in aria-pressed and the fill, never color alone. */
export const CHIP_CLASS = "min-h-11 rounded-lg border-2 px-3 text-sm font-semibold";

export const chipClass = (pressed: boolean) =>
  `${CHIP_CLASS} ${pressed ? "border-accent bg-accent text-accent-ink" : "border-line bg-surface text-ink hover:border-accent"}`;
