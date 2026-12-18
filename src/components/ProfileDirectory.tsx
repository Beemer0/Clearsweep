"use client";

import Link from "next/link";
import { useState } from "react";
import { BODY_TYPE_LABELS, countLabel } from "@/lib/labels";
import { vehicleHref } from "@/lib/routes";
import { BASELINE_IDS, type BaselineId, type Powertrain } from "@/schemas/enums";
import { NEUTRAL_BADGE_CLASS } from "./Badge";
import { chipClass } from "./chip";

/** One profile, already reduced to what the list shows: no voids are sent to the browser. */
export interface DirectoryRow {
  readonly id: string;
  readonly name: string;
  readonly years: string;
  readonly generationLabel: string;
  readonly bodyType: BaselineId;
  readonly powertrains: readonly Powertrain[];
  readonly modelSpecificAreas: number;
}

/** Body types that have profiles, most profiles first (ties in the usual body-type order). */
function bodyTypeCounts(rows: readonly DirectoryRow[]): Array<{ readonly bodyType: BaselineId; readonly count: number }> {
  return BASELINE_IDS.map((bodyType) => ({ bodyType, count: rows.filter((row) => row.bodyType === bodyType).length }))
    .filter(({ count }) => count > 0)
    .sort((a, b) => b.count - a.count);
}

function ProfileRow({ row }: { readonly row: DirectoryRow }) {
  return (
    <li>
      <Link href={vehicleHref(row.id)} className="flex min-h-14 flex-wrap items-center justify-between gap-2 p-4 hover:bg-raised">
        <span>
          <span className="block text-lg font-semibold text-ink">
            {row.name} · {row.years}
          </span>
          <span className="text-muted">{row.generationLabel}</span>
        </span>
        <span className="flex flex-wrap items-center gap-2">
          <span className="sr-only">Powertrains:</span>
          {row.powertrains.map((powertrain) => (
            <span key={powertrain} className={`rounded-md border px-2 py-0.5 text-xs font-bold tracking-wide ${NEUTRAL_BADGE_CLASS}`}>
              {powertrain}
            </span>
          ))}
          <span className="text-muted">{countLabel(row.modelSpecificAreas, "model-specific area")}</span>
        </span>
      </Link>
    </li>
  );
}

/**
 * The home page's verified profiles, filterable by body type. All is selected on first render, so
 * the static HTML (and anyone without JavaScript) gets every link.
 */
export function ProfileDirectory({ rows }: { readonly rows: readonly DirectoryRow[] }) {
  const [bodyType, setBodyType] = useState<BaselineId | null>(null);
  const visible = bodyType === null ? rows : rows.filter((row) => row.bodyType === bodyType);

  return (
    <div className="space-y-4">
      <div role="group" aria-label="Filter profiles by body type" className="no-print flex flex-wrap gap-2">
        <button type="button" aria-pressed={bodyType === null} className={chipClass(bodyType === null)} onClick={() => setBodyType(null)}>
          All ({rows.length})
        </button>
        {bodyTypeCounts(rows).map(({ bodyType: type, count }) => (
          <button key={type} type="button" aria-pressed={bodyType === type} className={chipClass(bodyType === type)} onClick={() => setBodyType(type)}>
            {BODY_TYPE_LABELS[type]} ({count})
          </button>
        ))}
      </div>
      <p role="status" className="text-sm text-muted">
        Showing {visible.length} of {rows.length} profiles.
      </p>
      <ul aria-label="Verified vehicle profiles" className="divide-y divide-line rounded-xl border border-glass-line glass">
        {visible.map((row) => <ProfileRow key={row.id} row={row} />)}
      </ul>
    </div>
  );
}
