import Link from "next/link";
import { Fragment } from "react";
import { vehicleHref } from "@/lib/routes";

export interface ProfileLink {
  readonly id: string;
  /** Vehicle and years, e.g. "Example Make Example Model 2019–2024". */
  readonly text: string;
}

/**
 * "<label>: …" under one of a profile's facts: links to related profiles, such as the others on its
 * platform. 44 px tall on screen; plain inline text on paper.
 */
export function ProfileLinks({ label, links }: { readonly label: string; readonly links: readonly ProfileLink[] }) {
  if (links.length === 0) return null;
  return (
    <p className="mt-1 font-normal text-muted">
      {label}:{" "}
      {links.map(({ id, text }, index) => (
        <Fragment key={id}>
          {index > 0 && ", "}
          <Link
            href={vehicleHref(id)}
            className="inline-flex min-h-11 items-center font-semibold text-accent underline print:inline print:min-h-0"
          >
            {text}
          </Link>
        </Fragment>
      ))}
    </p>
  );
}
