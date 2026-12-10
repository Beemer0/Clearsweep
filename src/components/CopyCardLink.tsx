"use client";

import { useEffect, useRef, useState, type MouseEvent } from "react";

/** How long the control reads "Copied" after a copy. */
const COPIED_MS = 2000;

/** A plain primary click: modified clicks (new tab, new window, download) are left to the browser. */
const isPlainClick = (event: MouseEvent) => event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;

/**
 * The card's link control: a real `#<id>` anchor, so right-click "copy link", no-JS reading and the
 * address bar all work, which on a plain click or tap also copies the full card URL. The anchor still
 * navigates, so the hash updates. Feedback is the control's own text and name ("Copied"), not a status
 * region, so cards never add live regions to the page.
 */
export function CopyCardLink({ id, title }: { readonly id: string; readonly title: string }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      window.clearTimeout(timer.current);
    };
  }, []);

  const onClick = (event: MouseEvent<HTMLAnchorElement>) => {
    if (!isPlainClick(event) || navigator.clipboard === undefined) return;
    navigator.clipboard
      .writeText(`${window.location.origin}${window.location.pathname}#${id}`)
      .then(() => {
        if (!mounted.current) return;
        setCopied(true);
        window.clearTimeout(timer.current);
        timer.current = window.setTimeout(() => setCopied(false), COPIED_MS);
      })
      .catch(() => {
        // No clipboard access: the anchor still moved to the card, so the address bar has the link.
      });
  };

  return (
    <a
      href={`#${id}`}
      onClick={onClick}
      aria-label={`${copied ? "Copied" : "Copy"} link to ${title}`}
      className="no-print inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-lg border border-line px-3 text-sm font-semibold text-accent"
    >
      {copied ? "Copied" : "Copy link"}
    </a>
  );
}
