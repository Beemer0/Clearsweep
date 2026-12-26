import type { MouseEvent } from "react";

/** A plain primary click: modified clicks (new tab, new window, download) are left to the browser. */
export const isPlainClick = (event: MouseEvent) => event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;

/** A key pressed the link. Such a click has no press count, except in Firefox, where only its pointer is empty. */
export function isKeyboardClick({ detail, nativeEvent }: MouseEvent): boolean {
  return detail === 0 || ("pointerType" in nativeEvent && nativeEvent.pointerType === "");
}
