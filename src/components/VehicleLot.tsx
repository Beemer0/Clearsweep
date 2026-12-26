"use client";

import Link from "next/link";
import type { MouseEvent, RefObject } from "react";
import { choiceHash, isInChoice, isSameChoice, makesOf, type BrowseData, type BrowseVehicle, type Choice } from "@/lib/browse";
import { BODY_NAMES } from "@/lib/labels";
import { baselineHref, vehicleHref } from "@/lib/routes";
import { BASELINE_IDS, type BaselineId } from "@/schemas/enums";
import { PILL_LINK_CLASS } from "./AboutPanel";
import { CarIcon } from "./CarDrawing";
import { isPlainClick } from "./plain-click";

interface ChoiceProps {
  readonly chosen: Choice | null;
  readonly onChoose: (choice: Choice) => void;
}

/** A link, so a press before the page's script runs still counts: the choice is read from the address. */
function choiceLink(choice: Choice, { chosen, onChoose }: ChoiceProps) {
  return {
    href: choiceHash(choice),
    "aria-current": isSameChoice(choice, chosen) ? ("true" as const) : undefined,
    onClick: (event: MouseEvent) => {
      if (!isPlainClick(event)) return;
      event.preventDefault();
      onChoose(choice);
    },
  };
}

/** Six parked vehicles, one per body type. */
function ParkingLot(props: ChoiceProps) {
  return (
    <ul role="list" aria-label="Body types" className="grid grid-cols-3 border-x-4 border-lane lg:grid-cols-6">
      {BASELINE_IDS.map((body) => (
        <li key={body} className="border-t-4 border-lane [&:not(:nth-child(3n+1))]:border-l-4 lg:[&:not(:first-child)]:border-l-4">
          <a
            {...choiceLink({ kind: "body", body }, props)}
            className="group flex h-full flex-col items-center justify-end gap-2.5 px-1 pb-2.5 pt-4 text-center text-[0.9375rem] font-bold aria-[current]:text-accent lg:gap-3 lg:px-2 lg:pb-3 lg:pt-5 lg:text-[1.0625rem]"
          >
            <CarIcon
              type={body}
              className="h-[10.5rem] w-auto max-w-full transition-transform duration-200 ease-out group-hover:translate-y-2 group-aria-[current]:translate-y-2 lg:h-[clamp(10.5rem,31vh,18rem)]"
            />
            {BODY_NAMES[body]}
          </a>
        </li>
      ))}
    </ul>
  );
}

const CHIP_CLASS =
  "inline-flex min-h-11 items-center rounded-xl bg-surface px-4 font-semibold transition-[background-color,color,scale] duration-150 hover:bg-raised active:scale-[0.96] aria-[current]:bg-accent aria-[current]:text-accent-ink";

function Makes({ makes, ...props }: ChoiceProps & { readonly makes: readonly string[] }) {
  return (
    <ul role="list" aria-label="Makes" className="flex flex-wrap justify-center gap-2 pb-3 pt-6">
      {makes.map((make) => (
        <li key={make}>
          <a {...choiceLink({ kind: "make", make }, props)} className={CHIP_CLASS}>
            {make}
          </a>
        </li>
      ))}
    </ul>
  );
}

const CARD_CLASS =
  "flex h-full min-h-14 items-center gap-3 rounded-xl bg-surface px-3.5 py-1.5 transition-[background-color,scale] duration-150 hover:bg-raised active:scale-[0.98] sm:min-h-[5.25rem] sm:gap-3.5 sm:rounded-2xl sm:py-3";

function VehicleCard({ href, paint, name, detail }: { readonly href: string; readonly paint: BaselineId; readonly name: string; readonly detail: string }) {
  return (
    <Link href={href} className={CARD_CLASS}>
      <CarIcon type={paint} className="h-11 w-auto shrink-0 sm:h-[3.875rem]" />
      <span className="flex min-w-0 flex-1 items-baseline justify-between gap-3 sm:block">
        <span className="block text-[1.0625rem] font-bold leading-tight text-balance">{name}</span>{" "}
        <span className="shrink-0 text-sm text-muted">{detail}</span>
      </span>
    </Link>
  );
}

/** Says plainly which models have no page, and links the typical layout instead. */
function NoPageYet({ choice, data }: { readonly choice: Choice; readonly data: BrowseData }) {
  if (choice.kind !== "make") return null;
  const models = data.unlisted.filter(({ make }) => make === choice.make);
  if (models.length === 0) return null;
  return (
    <div className="pt-6">
      <h3 className="mb-2.5 text-muted">No page yet. Typical layout instead:</h3>
      <ul role="list" className="flex flex-wrap gap-2">
        {models.map(({ model, bodyType }) => (
          <li key={model}>
            <Link href={baselineHref(bodyType)} className={PILL_LINK_CLASS}>
              {model}
              <span className="ml-2 text-sm font-normal text-muted">{BODY_NAMES[bodyType]}</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

const isShown = (vehicle: BrowseVehicle, choice: Choice | null) => choice === null || isInChoice(vehicle, choice);

interface VehicleLotProps extends ChoiceProps {
  readonly data: BrowseData;
  readonly list: RefObject<HTMLElement | null>;
}

/** The home page below the search box: body types, makes, and the vehicles of the one chosen. */
export function VehicleLot({ data, list, ...props }: VehicleLotProps) {
  const { chosen } = props;
  const { withPages, others } = makesOf(data);
  const count = chosen === null ? 0 : data.vehicles.filter((vehicle) => isInChoice(vehicle, chosen)).length;
  return (
    <>
      <ParkingLot {...props} />
      <Makes makes={[...withPages, ...others]} {...props} />
      {/* Outside the list: a status has to be on the page before its text comes, or it is not read out. */}
      <p role="status" className="sr-only">
        {chosen !== null && `${count} ${count === 1 ? "vehicle" : "vehicles"}`}
      </p>
      <section ref={list} aria-labelledby="list-heading" className={`scroll-mt-3 pt-3 ${chosen === null ? "until-chosen" : ""}`}>
        <h2 id="list-heading" tabIndex={-1} className="mb-3 text-xl font-bold tracking-tight">
          {chosen === null ? "All vehicles" : chosen.kind === "make" ? chosen.make : BODY_NAMES[chosen.body]}
        </h2>
        <ul role="list" className="grid gap-2 sm:gap-2.5 sm:grid-cols-[repeat(auto-fill,minmax(14.5rem,1fr))]">
          {BASELINE_IDS.map((body) => (
            <li key={body} hidden={chosen !== null && (chosen.kind === "make" || chosen.body !== body)}>
              <VehicleCard href={baselineHref(body)} paint={body} name={`Any ${BODY_NAMES[body]}`} detail="Typical layout" />
            </li>
          ))}
          {data.vehicles.map((vehicle) => (
            <li key={vehicle.id} hidden={!isShown(vehicle, chosen)}>
              <VehicleCard
                href={vehicleHref(vehicle.id)}
                paint={vehicle.bodyType}
                name={chosen?.kind === "make" ? vehicle.model : `${vehicle.make} ${vehicle.model}`}
                detail={vehicle.years}
              />
            </li>
          ))}
        </ul>
        {chosen !== null && <NoPageYet choice={chosen} data={data} />}
      </section>
    </>
  );
}
