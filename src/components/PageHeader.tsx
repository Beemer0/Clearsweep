import Link from "next/link";
import type { ReactNode } from "react";
import { PrintButton } from "./PrintButton";

interface Props {
  /** The small line above a guide's title. */
  readonly eyebrow?: string;
  readonly title: string;
  /** Vehicle pages: one line for the breadcrumb and print button, a smaller title and no eyebrow. */
  readonly compact?: boolean;
  readonly children?: ReactNode;
}

function Breadcrumb() {
  return (
    <nav aria-label="Breadcrumb" className="no-print">
      <Link href="/" className="inline-flex min-h-11 items-center font-semibold text-accent underline">
        ← All vehicles and guides
      </Link>
    </nav>
  );
}

/** Breadcrumb, title, page facts and the print button for guide and profile pages. */
export function PageHeader({ eyebrow, title, compact = false, children }: Props) {
  if (compact) {
    return (
      <header>
        <div className="mb-1 flex items-center justify-between gap-3">
          <Breadcrumb />
          <PrintButton compact />
        </div>
        <h1 className="text-2xl font-bold tracking-tight text-balance text-ink sm:text-4xl">{title}</h1>
        {children}
      </header>
    );
  }
  return (
    <header className="space-y-3">
      <Breadcrumb />
      <p className="text-sm font-bold uppercase tracking-wide text-muted">{eyebrow}</p>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h1 className="text-3xl font-bold tracking-tight text-ink sm:text-4xl">{title}</h1>
        <PrintButton />
      </div>
      {children}
    </header>
  );
}
