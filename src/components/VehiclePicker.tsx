"use client";

import Link from "next/link";
import { useId, useState, type ReactNode } from "react";
import type { PickerMake, PickerModel } from "@/lib/catalog";
import { BODY_TYPE_LABELS, formatYears } from "@/lib/labels";
import { baselineHref, vehicleHref } from "@/lib/routes";
import { EvHybridReminder } from "./EvHybridReminder";

const CURRENT_YEAR = new Date().getFullYear();
const SELECT_CLASS =
  "min-h-12 w-full rounded-xl border-2 border-line bg-surface px-3 text-lg text-ink focus:border-accent disabled:opacity-60";

interface YearOption {
  readonly year: number;
  readonly profileId: string;
  readonly label: string;
}

function yearOptions(model: PickerModel): YearOption[] {
  return model.profiles
    .flatMap((profile) => {
      // A current profile whose first model year is still ahead of the calendar year offers that year.
      const last = profile.yearEnd ?? Math.max(profile.yearStart, CURRENT_YEAR);
      return Array.from({ length: last - profile.yearStart + 1 }, (_, index) => ({
        year: last - index,
        profileId: profile.id,
        label: profile.label,
      }));
    })
    .sort((a, b) => b.year - a.year);
}

function Step({ id, number, label, children }: { id: string; number: number; label: string; children: ReactNode }) {
  return (
    <div>
      <label htmlFor={id} className="mb-2 block font-semibold text-ink">
        <span aria-hidden="true" className="mr-2 inline-flex h-7 w-7 items-center justify-center rounded-full bg-accent text-accent-ink">
          {number}
        </span>
        {label}
      </label>
      {children}
    </div>
  );
}

/** docs/PRD.md §8, "Model is in the registry, no profile". */
function NoProfileNote({ make, model }: { readonly make: PickerMake; readonly model: PickerModel }) {
  return (
    <div role="note" className="rounded-xl border-2 border-warn bg-warn-bg p-4 text-warn-ink">
      <p className="font-semibold">
        No verified profile for {make.name} {model.name} yet.
      </p>
      <Link href={baselineHref(model.bodyType)} className="mt-2 inline-flex min-h-11 items-center font-semibold underline">
        Use the {BODY_TYPE_LABELS[model.bodyType]} guide
      </Link>
      <EvHybridReminder className="mt-1" />
    </div>
  );
}

const modelOptionLabel = (model: PickerModel) => (model.profiles.length === 0 ? `${model.name} (no profile yet)` : model.name);

/** Make → Model → Year/Generation. Only years covered by a verified profile are offered. */
export function VehiclePicker({ makes }: { readonly makes: readonly PickerMake[] }) {
  const ids = { make: useId(), model: useId(), year: useId() };
  const [makeId, setMakeId] = useState("");
  const [modelId, setModelId] = useState("");
  const [year, setYear] = useState("");
  const make = makes.find((entry) => entry.id === makeId);
  const model = make?.models.find((entry) => entry.id === modelId);
  const years = model === undefined ? [] : yearOptions(model);
  const chosen = years.find((option) => String(option.year) === year);
  // PRD FR-2: a model with no profile skips the year step and shows the no-profile state.
  const skipYearStep = model !== undefined && years.length === 0;

  return (
    <div className="grid gap-4 md:grid-cols-3">
      <Step id={ids.make} number={1} label="Make">
        <select id={ids.make} value={makeId} className={SELECT_CLASS} onChange={(event) => { setMakeId(event.target.value); setModelId(""); setYear(""); }}>
          <option value="">Choose a make</option>
          {makes.map((entry) => (
            <option key={entry.id} value={entry.id}>{entry.name}</option>
          ))}
        </select>
      </Step>
      <Step id={ids.model} number={2} label="Model">
        <select id={ids.model} value={modelId} disabled={make === undefined || make.models.length === 0} className={SELECT_CLASS} onChange={(event) => { setModelId(event.target.value); setYear(""); }}>
          <option value="">{make !== undefined && make.models.length === 0 ? "No models listed yet" : "Choose a model"}</option>
          {make?.models.map((entry) => (
            <option key={entry.id} value={entry.id}>{modelOptionLabel(entry)}</option>
          ))}
        </select>
      </Step>
      {!skipYearStep && (
        <Step id={ids.year} number={3} label="Year / generation">
          <select id={ids.year} value={year} disabled={years.length === 0} className={SELECT_CLASS} onChange={(event) => setYear(event.target.value)}>
            <option value="">Choose a year</option>
            {years.map((option) => (
              <option key={`${option.profileId}-${option.year}`} value={option.year}>
                {option.year} — {option.label}
              </option>
            ))}
          </select>
        </Step>
      )}
      <div className="md:col-span-3" aria-live="polite">
        {make !== undefined && make.models.length === 0 && (
          <p className="rounded-xl border-2 border-warn bg-warn-bg p-4 font-semibold text-warn-ink">
            No models are listed for {make.name} yet. Choose the matching body type below.
          </p>
        )}
        {make !== undefined && model !== undefined && skipYearStep && <NoProfileNote make={make} model={model} />}
        {model !== undefined && years.length > 0 && chosen === undefined && (
          <div className="text-muted">
            <p>
              Verified profiles cover {model.profiles.map((profile) => formatYears(profile.yearStart, profile.yearEnd)).join(", ")}. For
              other years, use the body-type guide.
            </p>
            <Link href={baselineHref(model.bodyType)} className="inline-flex min-h-11 items-center font-semibold text-accent underline">
              Open the {BODY_TYPE_LABELS[model.bodyType]} guide
            </Link>
          </div>
        )}
        {make !== undefined && model !== undefined && chosen !== undefined && (
          <Link
            href={vehicleHref(chosen.profileId)}
            className="inline-flex min-h-12 items-center rounded-xl bg-accent px-5 text-lg font-semibold text-accent-ink"
          >
            Open the {chosen.year} {make.name} {model.name} guide
          </Link>
        )}
      </div>
    </div>
  );
}
