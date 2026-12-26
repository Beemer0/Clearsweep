"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type RefObject } from "react";
import { stepIndex } from "@/lib/active-index";
import { BODY_NAMES } from "@/lib/labels";
import { baselineHref } from "@/lib/routes";
import type { CatalogSearch, SearchHit, SearchResponse } from "@/lib/search";
import type { SearchDataset } from "@/lib/search-dataset";
import { Icon, ICON_BUTTON_CLASS } from "./icons";

export const NO_PROFILE_MESSAGE = "No page for that yet. Pick a body type below for the typical layout.";

export const SEARCH_LOAD_ERROR = "Search could not load. Reload the page, or pick a body type or make below.";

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

function isTypingTarget(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));
}

/** A registry model with no profile at all: it may still be a hybrid or an EV (docs/PRD.md §8). */
const isUnprofiledModel = (hit: SearchHit) =>
  hit.doc.kind === "model" && hit.doc.bodyType !== null && hit.doc.profileRanges.length === 0;

/** What choosing a result does: opens a page, or lists a make's vehicles. */
const isChoosable = ({ doc }: SearchHit) => doc.href !== null || doc.kind === "make";

const ROW_CLASS = "flex min-h-12 w-full flex-wrap items-center gap-x-2.5 rounded-[0.625rem] px-3.5 py-2 text-left hover:bg-raised data-active:bg-raised data-active:ring-2 data-active:ring-accent";

/** A result's place among the results that can be chosen, for arrow-key highlighting. */
interface HitNavigation {
  readonly id: string;
  readonly active: boolean;
}

/** docs/PRD.md §8: a model with no page, or with none for the year searched, says so and links the typical layout. */
function NoPageRow({ hit }: { readonly hit: SearchHit }) {
  const { doc, yearNote } = hit;
  if (doc.bodyType === null) return null;
  return (
    <div className="flex min-h-12 flex-wrap items-center justify-between gap-x-4 px-3.5">
      <p className="py-1">
        <span className="font-semibold">{doc.title}</span> <span className="text-sm text-muted">{yearNote ?? "No page yet."}</span>
      </p>
      <Link href={baselineHref(doc.bodyType)} className="inline-flex min-h-11 items-center font-semibold text-accent underline">
        Typical {BODY_NAMES[doc.bodyType]} layout
      </Link>
    </div>
  );
}

function HitRow({ hit, navigation, onMake }: { readonly hit: SearchHit; readonly navigation: HitNavigation | null; readonly onMake: (name: string) => void }) {
  const { doc } = hit;
  if (!isChoosable(hit)) return <NoPageRow hit={hit} />;
  const content = (
    <>
      <span className="font-semibold">{doc.title}</span> <span className="text-sm text-muted">{doc.subtitle}</span>
    </>
  );
  const row = { id: navigation?.id, "data-active": navigation?.active === true ? "true" : undefined, className: ROW_CLASS };
  if (doc.href === null) {
    return (
      <button type="button" {...row} onClick={() => onMake(doc.title)}>
        {content}
      </button>
    );
  }
  return (
    <Link {...row} href={doc.href}>
      {content}
    </Link>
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

/** The search box and, with a query, a 44 px Clear button (the browser's own clear icon is hidden in globals.css). */
function SearchField({ inputRef, query, onFocus, onChange, onKeyDown, onClear, controls, activeId }: FieldProps) {
  return (
    <div className="flex h-[3.75rem] items-center gap-2.5 search-field rounded-2xl border-2 border-field bg-surface pl-4 pr-2">
      <span className="text-muted">
        <Icon name="search" />
      </span>
      <label htmlFor="omnibox" className="sr-only">
        Make, model or year
      </label>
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
        placeholder="2024 Pacifica"
        autoComplete="off"
        spellCheck={false}
        className="h-full min-w-0 flex-1 bg-transparent text-[1.1875rem] placeholder:text-muted"
      />
      {query !== "" && (
        <button type="button" aria-label="Clear search" onClick={onClear} className={ICON_BUTTON_CLASS}>
          <Icon name="close" />
        </button>
      )}
    </div>
  );
}

interface ResultsProps {
  readonly response: SearchResponse | null;
  readonly hasQuery: boolean;
  readonly engineFailed: boolean;
  /** The results that can be chosen, in order: the arrow keys move through these. */
  readonly navigable: readonly SearchHit[];
  readonly activeIndex: number | null;
  readonly onMake: (name: string) => void;
}

const NOTE_CLASS = "px-3.5 py-2.5";

/** Everything under the box: load error, year-only hint, no-page note and the results. */
function OmniboxResults({ response, hasQuery, engineFailed, navigable, activeIndex, onMake }: ResultsProps) {
  if (engineFailed) {
    return (
      <p role="alert" className="mt-2 rounded-2xl bg-warn-bg px-5 py-3 font-semibold text-warn-ink">
        {SEARCH_LOAD_ERROR}
      </p>
    );
  }
  if (response === null || (!hasQuery && response.query.year === null)) return null;
  if (!hasQuery) return <p className="mt-2 px-5 text-muted">Add a make or model, like “{response.query.year} Pacifica”.</p>;
  const position = new Map(navigable.map((hit, index) => [hit.doc.id, index]));
  return (
    <div className="mt-2 rounded-2xl bg-surface p-1.5 shadow-card">
      {response.hits.length === 0 && (
        <p role="note" className={NOTE_CLASS}>
          {NO_PROFILE_MESSAGE}
        </p>
      )}
      {response.hits.length > 0 && (
        <ul id={RESULTS_ID} role="list">
          {response.hits.map((hit) => {
            const index = position.get(hit.doc.id);
            const navigation = index === undefined ? null : { id: optionId(index), active: index === activeIndex };
            return (
              <li key={hit.doc.id}>
                <HitRow hit={hit} navigation={navigation} onMake={onMake} />
              </li>
            );
          })}
        </ul>
      )}
      {response.hits.some(isUnprofiledModel) && (
        <p className="border-t border-line px-3.5 text-sm text-muted">
          Hybrid or electric?{" "}
          <Link href={baselineHref("ev_hybrid")} className="inline-flex min-h-11 items-center font-semibold text-accent underline">
            See where high voltage runs
          </Link>
        </p>
      )}
    </div>
  );
}

/**
 * Arrow-key highlighting over the results that can be chosen (Down and Up wrap); Enter chooses the
 * highlighted one, or the first one when nothing is highlighted.
 */
function useResultKeys(hits: readonly SearchHit[], open: (hit: SearchHit) => void) {
  const [active, setActive] = useState<number | null>(null);
  const navigable = useMemo(() => hits.filter(isChoosable), [hits]);
  const index = active !== null && active < navigable.length ? active : null;

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      if (navigable.length === 0) return;
      event.preventDefault();
      setActive(stepIndex(index, navigable.length, event.key === "ArrowDown" ? 1 : -1));
      return;
    }
    if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
    const hit = navigable[index ?? 0];
    if (hit === undefined) return;
    event.preventDefault();
    open(hit);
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

/** Instant search over the static catalog. Press "/" anywhere to focus it. `onMake` lists a make's vehicles. */
export function Omnibox({ dataset, onMake }: { readonly dataset: SearchDataset; readonly onMake: (name: string) => void }) {
  const { engine, load } = useSearchEngine(dataset);
  const router = useRouter();
  const [query, setQuery] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const response = useMemo(() => (engine.status === "ready" ? engine.search.search(query) : null), [engine, query]);
  const hasQuery = response !== null && response.query.tokens.length > 0;
  // Shown, not only announced, while the engine loads: a blank area would read as "no results".
  const waitingForEngine = engine.status === "loading" && query.trim() !== "";
  const pickMake = (name: string) => {
    setQuery("");
    onMake(name);
  };
  const keys = useResultKeys(hasQuery ? response.hits : NO_HITS, ({ doc }) => (doc.href === null ? pickMake(doc.title) : router.push(doc.href)));
  const activeHit = keys.index === null ? undefined : keys.navigable[keys.index];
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
      <p className={waitingForEngine ? "mt-2 px-5 text-muted" : "sr-only"} role="status" aria-live="polite">
        {liveStatus(
          hasQuery ? response.hits.length : null,
          waitingForEngine,
          activeHit === undefined || keys.index === null ? null : { title: activeHit.doc.title, position: keys.index + 1, count: keys.navigable.length },
        )}
      </p>
      <OmniboxResults response={response} hasQuery={hasQuery} engineFailed={engine.status === "failed"} navigable={keys.navigable} activeIndex={keys.index} onMake={pickMake} />
    </div>
  );
}
