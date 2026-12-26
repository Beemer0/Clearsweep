"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon, ICON_BUTTON_CLASS } from "./icons";

/** Back to the search, from every page but the one that has it. */
export function HeaderSearchLink() {
  if (usePathname() === "/") return null;
  return (
    <Link href="/" aria-label="Find a vehicle" className={ICON_BUTTON_CLASS}>
      <Icon name="search" />
    </Link>
  );
}
