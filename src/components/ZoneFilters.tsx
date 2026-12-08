"use client";

import type { VoidFilters } from "@/lib/filters";
import { CATEGORY_LABELS, ZONE_SHORT_LABELS } from "@/lib/labels";
import { VOID_CATEGORIES, ZONE_IDS, type Powertrain, type ZoneId } from "@/schemas/enums";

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

const CHIP = "min-h-11 rounded-lg border-2 px-3 text-sm font-semibold";
const chipClass = (pressed: boolean) =>
  `${CHIP} ${pressed ? "border-accent bg-accent text-accent-ink" : "border-line bg-surface text-ink hover:border-accent"}`;

function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border-2 border-line bg-surface px-3 font-semibold text-ink">
      <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} className="h-5 w-5 accent-[var(--cs-accent)]" />
      {label}
    </label>
  );
}

/** Zone, category and quick filters. Every control is at least 44 px tall. */
export function ZoneFilters({ filters, onChange, onReset, counts, zoneLabels, showBaselineToggle, powertrains }: Props) {
  const total = ZONE_IDS.reduce((sum, zone) => sum + counts[zone], 0);
  const set = (patch: Partial<VoidFilters>) => onChange({ ...filters, ...patch });

  return (
    <div className="no-print space-y-4">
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
            className="mt-2 min-h-11 w-full rounded-lg border-2 border-line bg-surface px-3 font-normal text-ink"
          >
            <option value="">All powertrains</option>
            {powertrains.map((powertrain) => <option key={powertrain} value={powertrain}>{powertrain}</option>)}
          </select>
        </label>
      )}
      <button type="button" className={`${CHIP} border-line bg-raised text-ink`} onClick={onReset}>
        Reset filters
      </button>
    </div>
  );
}
