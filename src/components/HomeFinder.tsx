"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { choiceFromHash, choiceHash, isSameChoice, makesOf, type BrowseData, type Choice } from "@/lib/browse";
import type { SearchDataset } from "@/lib/search-dataset";
import { Omnibox } from "./Omnibox";
import { VehicleLot } from "./VehicleLot";

const prefersStillness = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

function showList(list: HTMLElement | null, takesFocus: boolean): void {
  if (takesFocus) list?.querySelector<HTMLElement>("h2")?.focus({ preventScroll: true });
  list?.scrollIntoView?.({ block: "start", behavior: prefersStillness() ? "auto" : "smooth" });
}

/**
 * A choice pressed before the page's script ran: the browser followed the link by itself, so the address
 * is no longer the one this document was opened with. After Back, a reload or a shared link it still is.
 * WebKit leaves out the part after # when the offline copy answered, so a press is looked for as well,
 * and one in the search box is not a choice.
 */
function wasPressedEarly(): boolean {
  if (navigator.userActivation?.hasBeenActive !== true || document.activeElement instanceof HTMLInputElement) return false;
  const opened = performance.getEntriesByType("navigation")[0]?.name.split("#");
  const now = window.location.href.split("#");
  return opened !== undefined && opened[0] === now[0] && opened[1] !== now[1];
}

const neverChanges = () => () => {};

/** True for the first render on the exported HTML, false where the page is shown without loading it, as after Back. */
const useStartsOnExportedHtml = () => useRef(useSyncExternalStore(neverChanges, () => false, () => true));

/**
 * The home page: search, or choose a body type or make. The choice is in the address, so Back from a
 * vehicle returns to the same list. Nothing is stored.
 */
export function HomeFinder({ dataset, data }: { readonly dataset: SearchDataset; readonly data: BrowseData }) {
  const [chosen, setChosen] = useState<Choice | null>(null);
  const list = useRef<HTMLElement>(null);
  const startsOnExportedHtml = useStartsOnExportedHtml();
  /** Set by a choice pressed on this page, not by the address: only then does the page move to the list. */
  const goToList = useRef<"scroll" | "focus" | null>(null);
  const makes = useMemo(() => {
    const { withPages, others } = makesOf(data);
    return [...withPages, ...others];
  }, [data]);

  useEffect(() => {
    const followHash = () => {
      const { hash } = window.location;
      const linked = choiceFromHash(hash, makes);
      // Another link on the page, such as "Skip to content", leaves the list as it is.
      if (linked !== null || hash === "") setChosen(linked);
    };
    followHash();
    const startsWithChoice = choiceFromHash(window.location.hash, makes) !== null;
    if (startsWithChoice && startsOnExportedHtml.current && wasPressedEarly()) goToList.current = "scroll";
    window.addEventListener("hashchange", followHash);
    return () => window.removeEventListener("hashchange", followHash);
  }, [makes, startsOnExportedHtml]);

  useEffect(() => {
    if (goToList.current === null || chosen === null) return;
    showList(list.current, goToList.current === "focus");
    goToList.current = null;
  }, [chosen]);

  /** Choosing the same one again closes the list. */
  const choose = (choice: Choice) => {
    const next = isSameChoice(choice, chosen) ? null : choice;
    goToList.current = next === null ? null : "scroll";
    setChosen(next);
    window.history.replaceState(null, "", next === null ? `${window.location.pathname}${window.location.search}` : choiceHash(next));
  };
  /** From the search results, which close: the focus goes to the list, or it would be lost with them. */
  const chooseMake = (name: string) => {
    const make = makes.find((candidate) => candidate === name);
    if (make === undefined) return;
    const choice: Choice = { kind: "make", make };
    if (isSameChoice(choice, chosen)) {
      showList(list.current, true);
      return;
    }
    choose(choice);
    goToList.current = "focus";
  };

  return (
    <>
      <div className="mx-auto max-w-[41.25rem] pb-6 pt-3 sm:pt-5">
        <h1 className="mb-3.5 text-center text-[clamp(1.75rem,4vw,2.5rem)] font-bold leading-none tracking-tight">Find a vehicle</h1>
        <Omnibox dataset={dataset} onMake={chooseMake} />
      </div>
      <VehicleLot data={data} list={list} chosen={chosen} onChoose={choose} />
    </>
  );
}
