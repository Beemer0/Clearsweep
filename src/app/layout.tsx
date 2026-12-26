import type { Metadata, Viewport } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { HeaderSearchLink } from "@/components/HeaderSearchLink";
import { PrintFooterMeta } from "@/components/PrintFooterMeta";
import { ServiceWorkerRegistration } from "@/components/ServiceWorkerRegistration";
import { ThemeToggle } from "@/components/ThemeToggle";
import { DATA_VERSION } from "@/lib/data-version";
import { DISCLAIMER, SHORT_DISCLAIMER } from "@/lib/disclaimer";
import { ABOUT_HREF, BASE_PATH } from "@/lib/routes";
import { THEME_INIT_SCRIPT } from "@/lib/theme";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "ClearSweep", template: "%s · ClearSweep" },
  description:
    "Find the factory storage compartments and voids in a vehicle, each drawn in place with its source. Free and read-only.",
  manifest: `${BASE_PATH}/manifest.webmanifest`,
  icons: { icon: `${BASE_PATH}/icon.svg`, apple: `${BASE_PATH}/apple-touch-icon.png` },
};

export const viewport: Viewport = {
  themeColor: "#1d2126",
  colorScheme: "dark light",
};

/** A car from above. */
function Logo() {
  return (
    <svg viewBox="0 0 15 28" aria-hidden="true" className="h-7 w-[15px]">
      <rect x="1" y="1" width="13" height="26" rx="5" className="fill-accent" />
      <rect x="3.5" y="8" width="8" height="5" rx="1.5" className="fill-bg" />
      <rect x="3.5" y="19" width="8" height="3" rx="1.5" className="fill-bg" />
    </svg>
  );
}

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="en" className="dark" suppressHydrationWarning>
      <head>
        {/* Runs while the page is parsed, before first paint. Allowed by its hash in the CSP (src/lib/build/csp.ts). */}
        <script id="theme-init">{THEME_INIT_SCRIPT}</script>
      </head>
      <body className="flex min-h-dvh flex-col font-sans text-ink antialiased">
        <a
          href="#main"
          className="no-print sr-only rounded-lg bg-accent font-semibold text-accent-ink focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-50 focus:min-h-11 focus:px-4 focus:py-3"
        >
          Skip to content
        </a>
        <header className="no-print mx-auto flex h-14 w-full max-w-[77.5rem] items-center gap-1 px-3.5 sm:px-5">
          <Link href="/" aria-label="ClearSweep, home" className="mr-auto inline-flex min-h-11 items-center gap-2.5 text-[1.1875rem] font-extrabold tracking-tight">
            <Logo />
            ClearSweep
          </Link>
          <HeaderSearchLink />
          <ThemeToggle />
        </header>
        <div id="main" className="flex-1">
          {children}
        </div>
        <footer className="mx-auto w-full max-w-[77.5rem] px-3.5 py-5 text-sm text-muted sm:px-5">
          <p className="hidden print:block">{DISCLAIMER}</p>
          <div className="flex flex-wrap items-center gap-x-4">
            <p className="print:hidden">{SHORT_DISCLAIMER}</p>
            <p>Data as of {DATA_VERSION} (UTC)</p>
            <Link href={ABOUT_HREF} className="no-print inline-flex min-h-11 items-center font-semibold text-accent underline">
              About and sources
            </Link>
            <ServiceWorkerRegistration basePath={BASE_PATH} />
          </div>
          <PrintFooterMeta />
        </footer>
      </body>
    </html>
  );
}
