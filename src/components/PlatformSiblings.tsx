import Link from "next/link";
import { Fragment } from "react";
import type { PlatformSibling } from "@/lib/catalog";
import { vehicleHref } from "@/lib/routes";

/**
 * "Also on this platform: …" under a profile's platform: links to the other profiles sharing its
 * platformId. 44 px tall on screen; plain inline text on paper.
 */
export function PlatformSiblings({ siblings }: { readonly siblings: readonly PlatformSibling[] }) {
  if (siblings.length === 0) return null;
  return (
    <p className="mt-1 font-normal text-muted">
      Also on this platform:{" "}
      {siblings.map((sibling, index) => (
        <Fragment key={sibling.id}>
          {index > 0 && ", "}
          <Link
            href={vehicleHref(sibling.id)}
            className="inline-flex min-h-11 items-center font-semibold text-accent underline print:inline print:min-h-0"
          >
            {sibling.name} {sibling.years}
          </Link>
        </Fragment>
      ))}
    </p>
  );
}
