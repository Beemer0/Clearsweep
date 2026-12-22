"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type RefObject } from "react";
import { stepIndex } from "@/lib/active-index";
import { BODY_TYPE_LABELS } from "@/lib/labels";
import { baselineHref } from "@/lib/routes";
import type { CatalogSearch, SearchHit, SearchResponse } from "@/lib/search";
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

/** The result the arrow keys have highlighted, for the status line. */
interface ActiveHit {
  readonly title: string;
  readonly position: number;
  readonly count: number;
}

/**
 * The screen-reader status under the box: the highlighted result (so arrow-key movement is heard
 * even where a screen reader ignores aria-activedescendant on a text field), else the result count,
 * or that the engine is still loading.
 */
function liveStatus(hitCount: number | null, waitingForEngine: boolean, active: ActiveHit | null): string {
  if (active !== null) return `${active.title}, ${active.position} of ${active.count}. Press Enter to open.`;
  if (hitCount !== null) return `${hitCount} results`;
  return waitingForEngine ? "Loading search…" : "";
}

const RESULTS_ID = "omnibox-results";
const optionId = (index: number) => `omnibox-option-${index}`;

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

/** A result's place among the results that open a page, for arrow-key highlighting. */
interface HitNavigation {
  readonly id: string;
  readonly active: boolean;
}

function HitCard({ hit, navigation }: { readonly hit: SearchHit; readonly navigation: HitNavigation | null }) {
  const { doc } = hit;
  const active = navigation?.active === true;
  const heading = (
    <span className="flex flex-wrap items-center gap-2">
      <span className="text-lg font-semibold text-ink">{doc.title}</span>
      <span className="rounded-md border border-line px-2 py-0.5 text-xs font-semibold uppercase tracking-wide text-muted">
        {KIND_BADGE[doc.kind]}
      </span>
    </span>
  );
  return (
    <li className={`rounded-xl border p-4 ${active ? "border-accent bg-raised ring-2 ring-accent" : "border-line glass-card"}`}>
      {doc.href === null ? (
        heading
      ) : (
        <Link id={navigation?.id} data-active={active ? "true" : undefined} href={doc.href} className="block min-h-11 hover:underline">
          {heading}
        </Link>
      )}
      <p className="text-muted">{doc.subtitle}</p>
      <HitDetail hit={hit} />
    </li>
  );
}

const NO_HITS: readonly SearchHit[] = [];

interface FieldProps {
  readonly inputRef: RefObject<HTMLInputElement | null>;
  readonly query: string;
  readonly onFocus: () => void;
  readonly onChange: (query: string) => void;
  readonly onKeyDown: (event: KeyboardEvent<HTMLInputElement>) => void;
  readonly onClear: () => void;
  /** The results list, when there is one. */
  readonly controls: string | undefined;
  /** The highlighted result's id, when one is highlighted. */
  readonly activeId: string | undefined;
}

/** The labelled search box and, with a query, a 44 px Clear button (the browser's own clear icon is hidden in globals.css). */
function SearchField({ inputRef, query, onFocus, onChange, onKeyDown, onClear, controls, activeId }: FieldProps) {
  return (
    <>
      <label htmlFor="omnibox" className="mb-2 block text-base font-semibold text-ink">
        Search make, model, year or body type{" "}
        <span className="font-normal text-muted">
          (press <kbd className="rounded border border-line px-1.5">/</kbd>)
        </span>
      </label>
      <div className="flex gap-2">
        <input
          ref={inputRef}
          id="omnibox"
          type="search"
          value={query}
          onFocus={onFocus}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={onKeyDown}
          aria-controls={controls}
          aria-activedescendant={activeId}
          placeholder="e.g. 2016 grand caravan, chevy, f150, truck"
          autoComplete="off"
          spellCheck={false}
          className="min-h-14 min-w-0 flex-1 rounded-xl border-2 border-line glass-strong px-4 text-lg text-ink placeholder:text-muted focus:border-accent"
        />
        {query !== "" && (
          <button
            type="button"
            aria-label="Clear search"
            onClick={onClear}
            className="min-h-11 min-w-11 shrink-0 rounded-xl border-2 border-line bg-raised px-4 font-semibold text-ink hover:border-accent"
          >
            Clear
          </button>
        )}
      </div>
    </>
  );
}

interface ResultsProps {
  readonly response: SearchResponse | null;
  readonly hasQuery: boolean;
  readonly engineFailed: boolean;
  /** The results that open a page, in order: the arrow keys move through these. */
  readonly navigable: readonly SearchHit[];
  readonly activeIndex: number | null;
}

/** Everything under the box: load error, year-only hint, no-profile note, reminder and the results. */
function OmniboxResults({ response, hasQuery, engineFailed, navigable, activeIndex }: ResultsProps) {
  const position = new Map(navigable.map((hit, index) => [hit.doc.id, index]));
  return (
    <>
      {engineFailed && (
        <p role="alert" className="mt-3 rounded-xl border-2 border-warn bg-warn-bg p-4 font-semibold text-warn-ink">
          {SEARCH_LOAD_ERROR}
        </p>
      )}
      {!hasQuery && response !== null && response.query.year !== null && (
        <p className="mt-3 text-muted">Add a make or model to the year, for example “{response.query.year} grand caravan”.</p>
      )}
      {hasQuery && response !== null && (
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
            <EvHybridReminder className="rounded-xl border border-glass-line glass-card p-4 text-ink" />
          )}
          {response.hits.length > 0 && (
            <ul id={RESULTS_ID} className="space-y-3">
              {response.hits.map((hit) => {
                const index = position.get(hit.doc.id);
                const navigation = index === undefined ? null : { id: optionId(index), active: index === activeIndex };
                return <HitCard key={hit.doc.id} hit={hit} navigation={navigation} />;
              })}
            </ul>
          )}
        </div>
      )}
    </>
  );
}

/**
 * Arrow-key highlighting over the results that open a page (Down and Up wrap); Enter opens the
 * highlighted one, or the first one when nothing is highlighted.
 */
function useResultKeys(hits: readonly SearchHit[], open: (href: string) => void) {
  const [active, setActive] = useState<number | null>(null);
  const navigable = useMemo(() => hits.filter((hit) => hit.doc.href !== null), [hits]);
  const index = active !== null && active < navigable.length ? active : null;

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      if (navigable.length === 0) return;
      event.preventDefault();
      setActive(stepIndex(index, navigable.length, event.key === "ArrowDown" ? 1 : -1));
      return;
    }
    if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
    const href = navigable[index ?? 0]?.doc.href ?? null;
    if (href === null) return;
    event.preventDefault();
    open(href);
  };

  useEffect(() => {
    if (index !== null) document.getElementById(optionId(index))?.scrollIntoView?.({ block: "nearest" });
  }, [index]);

  return { navigable, index, onKeyDown, reset: () => setActive(null) };
}

/** Pressing "/" anywhere outside a text field focuses the search box. */
function useSlashToFocus(inputRef: RefObject<HTMLInputElement | null>) {
  useEffect(() => {
    function onKeyDown(event: globalThis.KeyboardEvent) {
      if (event.key !== "/" || event.metaKey || event.ctrlKey || event.altKey || isTypingTarget(event.target)) return;
      event.preventDefault();
      inputRef.current?.focus();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [inputRef]);
}

/**
 * Text typed before the page script hydrated the box: React keeps it in the box but not in state,
 * and the next render would write the empty state over it. WebKit often fires load before
 * hydrating, so a reader who starts typing at once hits this. Adopted once, on mount.
 */
function useTextTypedBeforeHydration(inputRef: RefObject<HTMLInputElement | null>, adopt: (text: string) => void) {
  const adoptOnMount = useRef(adopt);
  useEffect(() => {
    const typed = inputRef.current?.value ?? "";
    if (typed !== "") adoptOnMount.current(typed);
  }, [inputRef]);
}

/** Instant search over the static catalog. Press "/" anywhere to focus it. */
export function Omnibox({ dataset }: { readonly dataset: SearchDataset }) {
  const { engine, load } = useSearchEngine(dataset);
  const router = useRouter();
  const [query, setQuery] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const response = useMemo(() => (engine.status === "ready" ? engine.search.search(query) : null), [engine, query]);
  const hasQuery = response !== null && response.query.tokens.length > 0;
  const keys = useResultKeys(hasQuery ? response.hits : NO_HITS, (href) => router.push(href));
  const activeHit = keys.index === null ? undefined : keys.navigable[keys.index];
  // Shown, not only announced, while the engine loads: a blank area would read as "no results".
  const waitingForEngine = engine.status === "loading" && query.trim() !== "";
  const change = (next: string) => {
    setQuery(next);
    keys.reset();
  };
  const typeIn = (next: string) => {
    load();
    change(next);
  };

  useSlashToFocus(inputRef);
  useTextTypedBeforeHydration(inputRef, typeIn);

  return (
    <div>
      <SearchField
        inputRef={inputRef}
        query={query}
        onFocus={load}
        onChange={typeIn}
        onKeyDown={(event) => (event.key === "Escape" ? change("") : keys.onKeyDown(event))}
        onClear={() => {
          change("");
          inputRef.current?.focus();
        }}
        controls={hasQuery && response.hits.length > 0 ? RESULTS_ID : undefined}
        activeId={keys.index === null ? undefined : optionId(keys.index)}
      />
      <p className={waitingForEngine ? "mt-3 text-muted" : "sr-only"} role="status" aria-live="polite">
        {liveStatus(
          hasQuery ? response.hits.length : null,
          waitingForEngine,
          activeHit === undefined || keys.index === null ? null : { title: activeHit.doc.title, position: keys.index + 1, count: keys.navigable.length },
        )}
      </p>
      <OmniboxResults response={response} hasQuery={hasQuery} engineFailed={engine.status === "failed"} navigable={keys.navigable} activeIndex={keys.index} />
    </div>
  );
}
