"use client";

import { useId, useRef } from "react";
import type { VoidFilters } from "@/lib/filters";
import { CATEGORY_LABELS, ZONE_SHORT_LABELS } from "@/lib/labels";
import { VOID_CATEGORIES, ZONE_IDS, type Powertrain, type ZoneId } from "@/schemas/enums";
import { CHIP_CLASS, chipClass } from "./chip";

interface Props {
  readonly filters: VoidFilters;
  readonly onChange: (filters: VoidFilters) => void;
  readonly onReset: () => void;
  readonly counts: Readonly<Record<ZoneId, number>>;
  readonly zoneLabels: Readonly<Record<ZoneId, string>>;
  /** Vehicle pages only. */
  readonly showBaselineToggle: boolean;
  readonly powertrains: readonly Powertrain[];
}

function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border-2 border-line glass-card px-3 font-semibold text-ink">
      <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} className="h-5 w-5 accent-[var(--cs-accent)]" />
      {label}
    </label>
  );
}

/**
 * "Find on this page": a keyword box over the cards' text, with a 44 px Clear button while it holds
 * text (the browser's own clear icon is hidden in globals.css). Escape also empties it.
 */
function FindOnPage({ value, onChange }: { readonly value: string; readonly onChange: (value: string) => void }) {
  const id = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  return (
    <div>
      <label htmlFor={id} className="mb-2 block font-bold text-ink">
        Find on this page
      </label>
      <div className="flex gap-2">
        <input
          ref={inputRef}
          id={id}
          type="search"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Escape" && value !== "") onChange("");
          }}
          placeholder="e.g. battery, spare, jack, console"
          autoComplete="off"
          spellCheck={false}
          className="min-h-11 min-w-0 flex-1 rounded-lg border-2 border-line glass-card px-3 text-ink placeholder:text-muted focus:border-accent"
        />
        {value !== "" && (
          <button
            type="button"
            aria-label="Clear find on this page"
            onClick={() => {
              onChange("");
              inputRef.current?.focus();
            }}
            className={`${CHIP_CLASS} min-w-11 shrink-0 border-line bg-raised text-ink hover:border-accent`}
          >
            Clear
          </button>
        )}
      </div>
    </div>
  );
}

/** Keyword, zone, category and quick filters. Every control is at least 44 px tall. */
export function ZoneFilters({ filters, onChange, onReset, counts, zoneLabels, showBaselineToggle, powertrains }: Props) {
  const total = ZONE_IDS.reduce((sum, zone) => sum + counts[zone], 0);
  const set = (patch: Partial<VoidFilters>) => onChange({ ...filters, ...patch });

  return (
    <div className="no-print space-y-4">
      <FindOnPage value={filters.query} onChange={(query) => set({ query })} />
      <fieldset>
        <legend className="mb-2 font-bold text-ink">Zone</legend>
        <div className="flex flex-wrap gap-2">
          <button type="button" aria-pressed={filters.zone === null} className={chipClass(filters.zone === null)} onClick={() => set({ zone: null })}>
            All zones ({total})
          </button>
          {ZONE_IDS.map((zone) => (
            <button
              key={zone}
              type="button"
              aria-pressed={filters.zone === zone}
              title={zoneLabels[zone]}
              className={chipClass(filters.zone === zone)}
              onClick={() => set({ zone: filters.zone === zone ? null : zone })}
            >
              {ZONE_SHORT_LABELS[zone]} ({counts[zone]})
            </button>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend className="mb-2 font-bold text-ink">Category</legend>
        <div className="flex flex-wrap gap-2">
          <button type="button" aria-pressed={filters.category === null} className={chipClass(filters.category === null)} onClick={() => set({ category: null })}>
            All
          </button>
          {VOID_CATEGORIES.map((category) => (
            <button key={category} type="button" aria-pressed={filters.category === category} className={chipClass(filters.category === category)} onClick={() => set({ category: filters.category === category ? null : category })}>
              {CATEGORY_LABELS[category]}
            </button>
          ))}
        </div>
      </fieldset>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-1">
        <Toggle label="No tools only" checked={filters.noToolsOnly} onChange={(noToolsOnly) => set({ noToolsOnly })} />
        <Toggle label="Safety alerts only" checked={filters.safetyOnly} onChange={(safetyOnly) => set({ safetyOnly })} />
        {showBaselineToggle && (
          <Toggle label="Show body-type baseline areas" checked={filters.showBaseline} onChange={(showBaseline) => set({ showBaseline })} />
        )}
      </div>
      {powertrains.length > 1 && (
        <label className="block font-bold text-ink">
          Powertrain
          <select
            value={filters.powertrain ?? ""}
            onChange={(event) => set({ powertrain: event.target.value === "" ? null : (event.target.value as Powertrain) })}
            className="mt-2 min-h-11 w-full rounded-lg border-2 border-line glass-card px-3 font-normal text-ink"
          >
            <option value="">All powertrains</option>
            {powertrains.map((powertrain) => <option key={powertrain} value={powertrain}>{powertrain}</option>)}
          </select>
        </label>
      )}
      <button type="button" className={`${CHIP_CLASS} border-line bg-raised text-ink`} onClick={onReset}>
        Reset filters
      </button>
    </div>
  );
}
