import type { Metadata, Viewport } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { PrintFooterMeta } from "@/components/PrintFooterMeta";
import { ServiceWorkerRegistration } from "@/components/ServiceWorkerRegistration";
import { ThemeToggle } from "@/components/ThemeToggle";
import { DATA_VERSION } from "@/lib/data-version";
import { DISCLAIMER } from "@/lib/disclaimer";
import { ABOUT_HREF, BASE_PATH } from "@/lib/routes";
import { THEME_INIT_SCRIPT } from "@/lib/theme";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "ClearSweep", template: "%s · ClearSweep" },
  description:
    "Free, read-only technical training reference of factory vehicle voids, OEM storage compartments and safety-aware inspection guides.",
  manifest: `${BASE_PATH}/manifest.webmanifest`,
  icons: { icon: `${BASE_PATH}/icon.svg`, apple: `${BASE_PATH}/apple-touch-icon.png` },
};

export const viewport: Viewport = {
  themeColor: "#0a0c10",
  colorScheme: "dark light",
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="en" className="dark" suppressHydrationWarning>
      <head>
        {/* Runs while the page is parsed, before first paint. Allowed by its hash in the CSP (src/lib/build/csp.ts). */}
        <script id="theme-init">{THEME_INIT_SCRIPT}</script>
      </head>
      {/* The page background is on <html> (globals.css) so the blueprint backdrop on
          body::before / ::after is not painted over. */}
      <body className="flex min-h-dvh flex-col font-sans text-ink antialiased">
        <a
          href="#main"
          className="no-print sr-only rounded-lg bg-accent font-semibold text-accent-ink focus:not-sr-only focus:absolute focus:min-h-11 focus:px-4 focus:py-3 focus:left-3 focus:top-3 focus:z-50"
        >
          Skip to content
        </a>
        <header className="no-print sticky top-0 z-40 border-b border-glass-line glass">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-4 py-2 xs:gap-4">
            <Link href="/" className="inline-flex min-h-11 items-center text-xl font-bold tracking-tight text-ink">
              ClearSweep
            </Link>
            <nav aria-label="Site" className="flex items-center gap-1 xs:gap-2">
              <Link href={ABOUT_HREF} className="inline-flex min-h-11 items-center rounded-lg px-2 font-semibold text-accent underline xs:px-3">
                About
              </Link>
              <ThemeToggle />
            </nav>
          </div>
        </header>
        <div id="main" className="flex-1">
          {children}
        </div>
        <footer className="border-t border-glass-line glass px-4 py-6 text-sm text-muted">
          <div className="mx-auto max-w-6xl space-y-2">
            <p>{DISCLAIMER}</p>
            <p>
              Data as of {DATA_VERSION} (UTC). Code MIT; content CC BY-SA 4.0. Read-only: no accounts, no tracking.{" "}
              <Link href={ABOUT_HREF} className="no-print inline-flex min-h-11 items-center font-semibold text-accent underline">
                About, sources and privacy
              </Link>
            </p>
            <PrintFooterMeta />
            <ServiceWorkerRegistration basePath={BASE_PATH} />
          </div>
        </footer>
      </body>
    </html>
  );
}
