"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { flushSync } from "react-dom";
import { printedLine } from "@/lib/footer-status";
import { useOpenForPrint } from "./useOpenForPrint";

/**
 * The print-only footer line "Printed <YYYY-MM-DD> · <URL>" (PRD FR-11). The server cannot know
 * either value, so the first render is empty (hydration matches) and the line is filled in after
 * mounting, then refreshed on client navigation, hash changes and just before printing. On every page,
 * so this is also where closed parts are opened for paper.
 */
export function PrintFooterMeta() {
  const pathname = usePathname();
  const [line, setLine] = useState("");
  useOpenForPrint();

  useEffect(() => {
    const update = () => setLine(printedLine(new Date(), window.location.href));
    // Printing snapshots the page right after this event, so apply the update synchronously.
    const beforePrint = () => flushSync(update);
    update();
    window.addEventListener("beforeprint", beforePrint);
    window.addEventListener("hashchange", update);
    window.addEventListener("popstate", update);
    return () => {
      window.removeEventListener("beforeprint", beforePrint);
      window.removeEventListener("hashchange", update);
      window.removeEventListener("popstate", update);
    };
  }, [pathname]);

  return (
    <p data-testid="print-footer-meta" className="hidden print:block">
      {line}
    </p>
  );
}
