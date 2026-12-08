import Link from "next/link";
import type { ReactNode } from "react";
import { PrintButton } from "./PrintButton";

interface Props {
  readonly eyebrow: string;
  readonly title: string;
  readonly children?: ReactNode;
}

/** Breadcrumb, title, page facts and the print button for guide and profile pages. */
export function PageHeader({ eyebrow, title, children }: Props) {
  return (
    <header className="space-y-3">
      <nav aria-label="Breadcrumb" className="no-print">
        <Link href="/" className="inline-flex min-h-11 items-center font-semibold text-accent underline">
          ← All vehicles and guides
        </Link>
      </nav>
      <p className="text-sm font-bold uppercase tracking-wide text-muted">{eyebrow}</p>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h1 className="text-3xl font-bold tracking-tight text-ink sm:text-4xl">{title}</h1>
        <PrintButton />
      </div>
      {children}
    </header>
  );
}
