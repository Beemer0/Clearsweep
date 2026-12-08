import type { Metadata, Viewport } from "next";
import Link from "next/link";
import Script from "next/script";
import type { ReactNode } from "react";
import { ServiceWorkerRegistration } from "@/components/ServiceWorkerRegistration";
import { THEME_INIT_SCRIPT, ThemeToggle } from "@/components/ThemeToggle";
import { DISCLAIMER } from "@/lib/disclaimer";
import { BASE_PATH } from "@/lib/routes";
import "./globals.css";

const DATA_VERSION = process.env.NEXT_PUBLIC_DATA_VERSION ?? "dev";

export const metadata: Metadata = {
  title: { default: "ClearSweep", template: "%s · ClearSweep" },
  description:
    "Free, read-only field reference of vehicle OEM voids, factory storage and safety-aware inspection guides.",
  manifest: `${BASE_PATH}/manifest.webmanifest`,
  icons: { icon: `${BASE_PATH}/icon.svg` },
};

export const viewport: Viewport = {
  themeColor: "#0a0c10",
  colorScheme: "dark light",
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="en" className="dark" suppressHydrationWarning>
      <body className="flex min-h-dvh flex-col bg-bg font-sans text-ink antialiased">
        <Script id="theme-init" strategy="beforeInteractive">
          {THEME_INIT_SCRIPT}
        </Script>
        <a
          href="#main"
          className="no-print sr-only rounded-lg bg-accent px-4 py-3 font-semibold text-accent-ink focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-50"
        >
          Skip to content
        </a>
        <header className="no-print border-b border-line bg-surface">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-2">
            <Link href="/" className="inline-flex min-h-11 items-center text-xl font-bold tracking-tight text-ink">
              ClearSweep
            </Link>
            <ThemeToggle />
          </div>
        </header>
        <div id="main" className="flex-1">
          {children}
        </div>
        <footer className="border-t border-line bg-surface px-4 py-6 text-sm text-muted">
          <div className="mx-auto max-w-6xl space-y-2">
            <p>{DISCLAIMER}</p>
            <p>
              Data as of {DATA_VERSION}. Code MIT; content CC BY-SA 4.0. Read-only: no accounts, no tracking.
            </p>
          </div>
        </footer>
        <ServiceWorkerRegistration basePath={BASE_PATH} dataVersion={DATA_VERSION} />
      </body>
    </html>
  );
}
