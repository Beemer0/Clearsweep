/** Line icons for buttons. Decoration: the button carries the name. */

const PATHS = {
  search: "M18 11a7 7 0 1 1-14 0 7 7 0 0 1 14 0ZM16 16l4.5 4.5",
  print: "M7 9V4h10v5M7 18H4v-7h16v7h-3M8 15h8v6H8z",
  up: "m6 15 6-6 6 6",
  down: "m6 9 6 6 6-6",
  close: "m6 6 12 12M18 6 6 18",
  link: "M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71",
  check: "m5 12.5 4.5 4.5L19 7.5",
  moon: "M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5Z",
  sun: "M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM12 3v1.5M12 19.5V21M3 12h1.5M19.5 12H21M5.6 5.6l1.1 1.1M17.3 17.3l1.1 1.1M18.4 5.6l-1.1 1.1M6.7 17.3l-1.1 1.1",
} as const;

export function Icon({ name, className = "h-[22px] w-[22px]" }: { readonly name: keyof typeof PATHS; readonly className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={`shrink-0 ${className}`} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d={PATHS[name]} />
    </svg>
  );
}

/** A 44 px square button or link that shows only an icon. */
export const ICON_BUTTON_CLASS =
  "inline-grid h-11 w-11 shrink-0 place-items-center rounded-xl text-muted transition-[background-color,color,scale] duration-150 hover:bg-raised hover:text-ink active:scale-[0.96]";
