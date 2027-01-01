import { useEffect, useRef, useState, useSyncExternalStore, type RefObject } from "react";
import { stepIndex } from "@/lib/active-index";
import { hazardLine } from "@/lib/hazards";
import type { Spot } from "@/lib/spots";
import type { Powertrain } from "@/schemas/enums";
import type { StepDirection } from "./SpotCard";

const ZONE_HASH = /^#zone-(.+)$/;

/** The glove compartment when there is one, else the first spot from the front. */
export function firstChoice(spots: readonly Spot[]): string | null {
  const inDash = spots.filter(({ entry }) => entry.pin.area === "instrument_panel");
  return (inDash.find(({ entry }) => entry.pin.side === "passenger") ?? inDash[0] ?? spots[0])?.entry.id ?? null;
}

/** The spot a #<spot id> or #zone-<zone id> link points to. */
function linkedSpot(hash: string, spots: readonly Spot[]): string | null {
  const zone = ZONE_HASH.exec(hash)?.[1];
  const linked = spots.find(({ entry }) => (zone === undefined ? `#${entry.id}` === hash : entry.zone === zone));
  return linked?.entry.id ?? null;
}

/**
 * A name pressed while the page's script was still loading. Next.js puts back the address the page was
 * opened with when it takes over, without the press; the browser still knows the card as :target.
 */
function takeEarlyPress(root: HTMLElement | null, spots: readonly Spot[]): void {
  const pressed = root?.querySelector(":target")?.id;
  if (!spots.some(({ entry }) => entry.id === pressed)) return;
  window.history.replaceState(null, "", `#${pressed}`);
}

export const isOnPowertrain = ({ entry }: Spot, powertrain: Powertrain | null) =>
  powertrain === null || (entry.appliesTo?.powertrains?.includes(powertrain) ?? true);

/** The page's script is running: from there on the state, not the address, picks the card. */
const neverChanges = () => () => undefined;

/** What a screen reader says after a choice: the card's name and its warning line. */
function announcement({ entry }: Spot): string {
  const hazard = hazardLine(entry.safetyHazards, entry.accessLevel);
  return hazard === null ? entry.pin.label : `${entry.pin.label}. ${hazard.text}`;
}

/** Where the focus goes with a choice: to the same arrow on the new card, to the card itself, or to its name in the list. */
type FocusTarget = StepDirection | "card" | "name";

const nameOf = (id: string) => document.getElementById(`name-${id}`);

function elementFor(id: string, target: FocusTarget): HTMLElement | null | undefined {
  if (target === "name") return nameOf(id);
  const card = document.getElementById(id);
  return target === "card" ? card : card?.querySelector<HTMLElement>(`[data-step="${target}"]`);
}

const moveFocus = (id: string, target: FocusTarget) => elementFor(id, target)?.focus({ preventScroll: true });

/** Closes what was opened, so each spot starts with its short card. */
function closeDetails(root: HTMLElement | null): void {
  root?.querySelectorAll<HTMLDetailsElement>("details[open]").forEach((details) => {
    details.open = false;
  });
}

/**
 * Which spot and which powertrain are chosen. The choice goes into the address (never into storage),
 * so a copied address or a reload shows the same spot.
 */
export function useSpotChoice(spots: readonly Spot[], cards: RefObject<HTMLElement | null>) {
  const [selectedId, setSelectedId] = useState(() => firstChoice(spots));
  const [powertrain, setPowertrain] = useState<Powertrain | null>(null);
  const isLive = useSyncExternalStore(neverChanges, () => true, () => false);
  /** Said to screen readers after a choice, never on load. */
  const [announced, setAnnounced] = useState("");
  const focusNext = useRef<FocusTarget | null>(null);

  useEffect(() => {
    const followHash = () => {
      const linked = linkedSpot(window.location.hash, spots);
      if (linked === null) return;
      setPowertrain(null);
      setSelectedId(linked);
    };
    takeEarlyPress(cards.current, spots);
    followHash();
    window.addEventListener("hashchange", followHash);
    return () => window.removeEventListener("hashchange", followHash);
  }, [spots, cards]);

  // The new card can take the focus only once it is on screen.
  useEffect(() => {
    if (focusNext.current === null || selectedId === null) return;
    moveFocus(selectedId, focusNext.current);
    if (focusNext.current !== "card") nameOf(selectedId)?.scrollIntoView?.({ block: "nearest" });
    focusNext.current = null;
  }, [selectedId]);

  const shown = spots.filter((spot) => isOnPowertrain(spot, powertrain));

  const show = (spot: Spot) => {
    const { id } = spot.entry;
    closeDetails(cards.current);
    setSelectedId(id);
    setAnnounced(announcement(spot));
    window.history.replaceState(null, "", `#${id}`);
  };

  /** With the keyboard a name works as the link it is: the focus goes to the card. */
  const choose = (id: string, byKeyboard = false) => {
    const spot = spots.find(({ entry }) => entry.id === id);
    if (spot === undefined) return;
    if (byKeyboard && id === selectedId) moveFocus(id, "card");
    else if (byKeyboard) focusNext.current = "card";
    show(spot);
  };

  const step = (direction: StepDirection, focus: FocusTarget = direction) => {
    const current = shown.findIndex(({ entry }) => entry.id === selectedId);
    const index = stepIndex(current === -1 ? null : current, shown.length, direction === "next" ? 1 : -1);
    const next = index === null ? undefined : shown[index];
    if (next === undefined) return;
    focusNext.current = focus;
    show(next);
  };

  const choosePowertrain = (next: Powertrain | null) => {
    setPowertrain(next);
    const left = spots.filter((spot) => isOnPowertrain(spot, next));
    if (left.some(({ entry }) => entry.id === selectedId)) return;
    const first = left.find(({ entry }) => entry.id === firstChoice(left));
    if (first === undefined) setSelectedId(null);
    else show(first);
  };

  return { selectedId, powertrain, isLive, announced, shown, choose, step, choosePowertrain };
}
