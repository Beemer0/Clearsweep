import { useCallback, useEffect, useState } from "react";
import { copyText } from "@/lib/copy-text";

export type CopyOutcome = "copied" | "failed";

export const COPY_MESSAGES: Readonly<Record<CopyOutcome, string>> = {
  copied: "Link copied",
  failed: "Couldn’t copy the link",
};

const MESSAGE_MS = 2000;

/** How the last press went. `press` tells a second one apart, so that it is said again. */
export interface CopyResult {
  readonly id: string;
  readonly outcome: CopyOutcome;
  readonly press: number;
}

/** This page's address with the spot's id, whatever the address bar holds now. */
const spotUrl = (id: string) => `${window.location.origin}${window.location.pathname}#${id}`;

/** Copies a link to a spot, and says how it went for two seconds or until another spot is chosen. */
export function useLinkCopy(selectedId: string | null) {
  const [last, setLast] = useState<CopyResult | null>(null);
  // Another spot was chosen: gone for good, so coming back does not bring it up again.
  if (last !== null && last.id !== selectedId) setLast(null);

  useEffect(() => {
    if (last === null) return;
    const timer = window.setTimeout(() => setLast(null), MESSAGE_MS);
    return () => window.clearTimeout(timer);
  }, [last]);

  const copyLink = useCallback(async (id: string) => {
    const copied = await copyText(spotUrl(id));
    setLast((previous) => ({ id, outcome: copied ? "copied" : "failed", press: (previous?.press ?? 0) + 1 }));
  }, []);

  return { copyResult: last, copyLink };
}
