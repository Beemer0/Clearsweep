import type { MouseEvent } from "react";

/** A plain primary click: modified clicks (new tab, new window, download) are left to the browser. */
export const isPlainClick = (event: MouseEvent) => event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
