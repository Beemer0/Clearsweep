import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Page not found" };

/** Replaces Next's default 404, whose inline styles the Content-Security-Policy blocks. */
export default function NotFound() {
  return (
    <main className="mx-auto max-w-3xl space-y-4 px-4 py-12">
      <h1 className="text-3xl font-bold tracking-tight text-ink">Page not found</h1>
      <p className="text-lg text-muted">There is no page at this address. The link may be mistyped or out of date.</p>
      <p>
        <Link href="/" className="inline-flex min-h-11 items-center font-semibold text-accent underline">
          Go to search and body-type guides
        </Link>
      </p>
    </main>
  );
}
