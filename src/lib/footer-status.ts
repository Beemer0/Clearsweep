/**
 * Footer status lines, computed in the browser only (after hydration) and never stored:
 * the print-only "Printed <date> · <URL>" line (PRD FR-11) and the offline-readiness line (FR-12).
 */

/** The local calendar date as YYYY-MM-DD: what a reader expects to see on their printout. */
export function localDate(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function printedLine(date: Date, url: string): string {
  return `Printed ${localDate(date)} · ${url}`;
}

export const OFFLINE_MESSAGES = {
  offlineSaved: "Offline — using saved copy.",
  offline: "Offline.",
  saving: "Saving offline copy…",
  ready: "Available offline.",
} as const;

export type OfflineMessage = (typeof OFFLINE_MESSAGES)[keyof typeof OFFLINE_MESSAGES];

export interface OfflineState {
  readonly online: boolean;
  /** A service worker controls this page. */
  readonly controlled: boolean;
  /** A worker is installing (or installed and about to activate). */
  readonly installing: boolean;
  /** A worker is active: the offline copy is saved. */
  readonly active: boolean;
}

/** Connection first, then whether the offline copy exists or is being saved; nothing otherwise. */
export function offlineStatus(state: OfflineState): OfflineMessage | null {
  if (!state.online) return state.controlled ? OFFLINE_MESSAGES.offlineSaved : OFFLINE_MESSAGES.offline;
  if (state.controlled || state.active) return OFFLINE_MESSAGES.ready;
  return state.installing ? OFFLINE_MESSAGES.saving : null;
}
