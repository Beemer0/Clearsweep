import { useEffect } from "react";

const CLOSED_PARTS = "details.print-open:not([open])";

/** globals.css opens these parts on paper through ::details-content, where the browser has it. */
const cssOpensThem = () => typeof CSS !== "undefined" && CSS.supports("selector(::details-content)");

/** Elsewhere (Safari before 18.4), opens every closed part for printing, then closes those again. */
export function useOpenForPrint(): void {
  useEffect(() => {
    if (cssOpensThem()) return;
    let opened: readonly HTMLDetailsElement[] = [];
    const setOpen = (open: boolean) => {
      for (const part of opened) part.open = open;
    };
    const beforePrint = () => {
      opened = [...document.querySelectorAll<HTMLDetailsElement>(CLOSED_PARTS)];
      setOpen(true);
    };
    const afterPrint = () => {
      setOpen(false);
      opened = [];
    };
    window.addEventListener("beforeprint", beforePrint);
    window.addEventListener("afterprint", afterPrint);
    return () => {
      window.removeEventListener("beforeprint", beforePrint);
      window.removeEventListener("afterprint", afterPrint);
    };
  }, []);
}
