import Link from "next/link";
import type { OtherGeneration } from "@/lib/catalog";
import { vehicleHref } from "@/lib/routes";
import { PILL_LINK_CLASS } from "./AboutPanel";

interface OtherGenerationsProps {
  /** Make and model, for a screen reader only: the page's title already shows them. */
  readonly name: string;
  readonly generations: readonly OtherGeneration[];
}

/** "Other years: …": one press from a vehicle's page to another generation of the same model. */
export function OtherGenerations({ name, generations }: OtherGenerationsProps) {
  if (generations.length === 0) return null;
  return (
    <nav aria-label="Other generations" className="no-print flex flex-wrap items-center gap-2">
      <span className="text-muted">Other years:</span>
      {generations.map(({ id, yearsShort }) => (
        <Link key={id} href={vehicleHref(id)} aria-label={`${name} ${yearsShort}`} className={PILL_LINK_CLASS}>
          {yearsShort}
        </Link>
      ))}
    </nav>
  );
}
