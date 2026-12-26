"use client";

import { Icon, ICON_BUTTON_CLASS } from "./icons";

/** Prints the black-on-white field sheet: every card in full, whatever is chosen on screen. */
export function PrintButton() {
  return (
    <button type="button" aria-label="Print field sheet" title="Print field sheet" onClick={() => window.print()} className={`no-print ${ICON_BUTTON_CLASS}`}>
      <Icon name="print" />
    </button>
  );
}
