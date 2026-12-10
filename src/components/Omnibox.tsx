"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { BODY_TYPE_LABELS } from "@/lib/labels";
import { baselineHref } from "@/lib/routes";
import type { CatalogSearch, SearchHit } from "@/lib/search";
import type { SearchDataset } from "@/lib/search-dataset";
import { EvHybridReminder } from "./EvHybridReminder";

export const NO_PROFILE_MESSAGE =
  "No model-specific profile yet — choose the matching body type below for a standard OEM void checklist";

export const SEARCH_LOAD_ERROR = "Search could not load. Reload the page, or use the picker and body-type guides below.";

/**
 * The search engine (MiniSearch and the index over the dataset) is a separate chunk, loaded the
 * first time the box is focused or typed in: the home page does not pay for it up front.
 */
type Engine =
  | { readonly status: "idle" | "loading" | "failed" }
  | { readonly status: "ready"; readonly search: CatalogSearch };

function useSearchEngine(dataset: SearchDataset): { readonly engine: Engine; readonly load: () => void } {
  const [engine, setEngine] = useState<Engine>({ status: "idle" });
  const load = () => {
    if (engine.status === "loading" || engine.status === "ready") return;
    setEngine({ status: "loading" });
    import("@/lib/search")
      .then(({ createCatalogSearch }) => setEngine({ status: "ready", search: createCatalogSearch(dataset) }))
      .catch(() => setEngine({ status: "failed" }));
  };
  return { engine, load };
}

/** The screen-reader status under the box: the result count, or that the engine is still loading. */
function liveStatus(hitCount: number | null, waitingForEngine: boolean): string {
  if (hitCount !== null) return `${hitCount} results`;
  return waitingForEngine ? "Loading search…" : "";
}

const KIND_BADGE: Readonly<Record<SearchHit["doc"]["kind"], string>> = {
  vehicle: "Verified profile",
  model: "Model",
  make: "Make",
  baseline: "Body-type guide",
};

function isTypingTarget(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));
}

/** A registry model with no profile at all: the case PRD §8 pairs with the EV / Hybrid reminder. */
const isUnprofiledModel = (hit: SearchHit) =>
  hit.doc.kind === "model" && hit.doc.bodyType !== null && hit.doc.profileRanges.length === 0;

function HitDetail({ hit }: { readonly hit: SearchHit }) {
  const { doc } = hit;
  if (doc.kind === "model" && doc.bodyType !== null) {
    // docs/PRD.md §8: a registry model with no profile, or with none for the year searched.
    const noProfile = doc.profileRanges.length === 0;
    const note = noProfile ? `No verified profile for ${doc.title} yet.` : (hit.yearNote ?? "Choose a year in the picker.");
    return (
      <div className="mt-1 text-muted">
        <p>{note}</p>
        <Link href={baselineHref(doc.bodyType)} className="inline-flex min-h-11 items-center font-semibold text-accent underline">
          Open the {BODY_TYPE_LABELS[doc.bodyType]} guide
        </Link>
      </div>
    );
  }
  if (doc.kind === "make") {
    return <p className="mt-1 text-muted">Pick a model in the picker below, or choose a body type.</p>;
  }
  return null;
}

function HitCard({ hit }: { readonly hit: SearchHit }) {
  const { doc } = hit;
  const heading = (
    <span className="flex flex-wrap items-center gap-2">
      <span className="text-lg font-semibold text-ink">{doc.title}</span>
      <span className="rounded-md border border-line px-2 py-0.5 text-xs font-semibold uppercase tracking-wide text-muted">
        {KIND_BADGE[doc.kind]}
      </span>
    </span>
  );
  return (
    <li className="rounded-xl border border-line bg-surface p-4">
      {doc.href === null ? (
        heading
      ) : (
        <Link href={doc.href} className="block min-h-11 hover:underline">
          {heading}
        </Link>
      )}
      <p className="text-muted">{doc.subtitle}</p>
      <HitDetail hit={hit} />
    </li>
  );
}

/** Instant search over the static catalog. Press "/" anywhere to focus it. */
export function Omnibox({ dataset }: { readonly dataset: SearchDataset }) {
  const { engine, load } = useSearchEngine(dataset);
  const [query, setQuery] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const response = useMemo(() => (engine.status === "ready" ? engine.search.search(query) : null), [engine, query]);
  const hasQuery = response !== null && response.query.tokens.length > 0;
  // Shown, not only announced, while the engine loads: a blank area would read as "no results".
  const waitingForEngine = engine.status === "loading" && query.trim() !== "";

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== "/" || event.metaKey || event.ctrlKey || event.altKey || isTypingTarget(event.target)) return;
      event.preventDefault();
      inputRef.current?.focus();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  return (
    <div>
      <label htmlFor="omnibox" className="mb-2 block text-base font-semibold text-ink">
        Search make, model, year or body type{" "}
        <span className="font-normal text-muted">
          (press <kbd className="rounded border border-line px-1.5">/</kbd>)
        </span>
      </label>
      <input
        ref={inputRef}
        id="omnibox"
        type="search"
        value={query}
        onFocus={load}
        onChange={(event) => {
          load();
          setQuery(event.target.value);
        }}
        onKeyDown={(event) => event.key === "Escape" && setQuery("")}
        placeholder="e.g. 2016 grand caravan, chevy, f150, truck"
        autoComplete="off"
        spellCheck={false}
        className="min-h-14 w-full rounded-xl border-2 border-line bg-surface px-4 text-lg text-ink placeholder:text-muted focus:border-accent"
      />
      <p className={waitingForEngine ? "mt-3 text-muted" : "sr-only"} role="status" aria-live="polite">
        {liveStatus(hasQuery ? response.hits.length : null, waitingForEngine)}
      </p>
      {engine.status === "failed" && (
        <p role="alert" className="mt-3 rounded-xl border-2 border-warn bg-warn-bg p-4 font-semibold text-warn-ink">
          {SEARCH_LOAD_ERROR}
        </p>
      )}
      {!hasQuery && response !== null && response.query.year !== null && (
        <p className="mt-3 text-muted">Add a make or model to the year, for example “{response.query.year} grand caravan”.</p>
      )}
      {hasQuery && (
        <div className="mt-4 space-y-3">
          {!response.hasProfileMatch && (
            <div role="note" className="rounded-xl border-2 border-warn bg-warn-bg p-4 text-warn-ink">
              <p className="font-semibold">{NO_PROFILE_MESSAGE}</p>
              <a href="#body-types" className="mt-2 inline-flex min-h-11 items-center font-semibold underline">
                Go to body-type guides
              </a>
            </div>
          )}
          {response.hits.some(isUnprofiledModel) && (
            // Once per result list, before the results: many unprofiled models can match one query.
            <EvHybridReminder className="rounded-xl border border-line bg-surface p-4 text-ink" />
          )}
          {response.hits.length > 0 && (
            <ul className="space-y-3">
              {response.hits.map((hit) => (
                <HitCard key={hit.doc.id} hit={hit} />
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
