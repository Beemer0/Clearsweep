import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { Chevron } from "@/components/Chevron";
import { PILL_LINK_CLASS } from "@/components/AboutPanel";
import { Badge, NEUTRAL_BADGE_CLASS, ORIGIN_BADGE_CLASS } from "@/components/Badge";
import { getContent } from "@/lib/content/repository";
import { REVIEW_INTERVAL_MONTHS, summarizeCoverage, type CoverageSummary } from "@/lib/coverage";
import { DATA_VERSION } from "@/lib/data-version";
import { DISCLAIMER } from "@/lib/disclaimer";
import { BODY_NAMES, ORIGIN_LABELS, VERIFICATION_LABELS, type VoidOrigin } from "@/lib/labels";
import { baselineHref } from "@/lib/routes";
import { BASELINE_IDS, VERIFICATION_LEVELS, type VerificationLevel } from "@/schemas/enums";

export const metadata: Metadata = {
  title: "About and sources",
  description: "How ClearSweep is organized and sourced, what it covers, how it handles privacy, its licenses and how to contribute.",
};

const ORIGINS: readonly VoidOrigin[] = ["vehicle", "platform", "baseline"];

const ORIGIN_MEANINGS: Readonly<Record<VoidOrigin, string>> = {
  vehicle: "Documented for this model generation.",
  platform: "Documented for a platform this vehicle shares with other models. Shown on the pages built on it, unless a page excludes it.",
  baseline:
    "Typical for the body type (and, for hybrid and electric models, the high-voltage guide), not a fact about this model. In the guides, and at the end of a vehicle's printed sheet.",
};

const LEVEL_MEANINGS: Readonly<Record<VerificationLevel, string>> = {
  oem_documented:
    "Stated in public OEM documentation: an owner's, service or body-repair manual, an emergency response guide, or official press material. The card cites the document with a page, section or link.",
  community_verified:
    "Confirmed in the field and supplied as a scrubbed field note, cited by an opaque reference instead of a link. Field notes go through maintainer review.",
  general_anatomy:
    "Construction common to a body type, cited to a published reference. Used only in the body-type guides, never for a specific model.",
};

const BUILD_CHECKS: readonly string[] = [
  "Every inspection area has a source, a verification level and at least one safety hazard (or “none noted”). A card starts with its warning; the printed sheet gives every hazard in full.",
  "Each verification level accepts only matching sources: OEM documents for OEM documented, field notes for Community verified.",
  "General anatomy appears only in the body-type guides.",
  "Fastener and tool-size notes appear only on OEM-documented areas.",
  "A profile's generation, model years, powertrains and platform cite OEM documents.",
  "Text that looks like a VIN, an email address or a phone number is rejected.",
  "Content that breaks any of these rules stops the build, so it cannot be published.",
];

const REVIEW_RULES: readonly string[] = [
  "Sources are real and support the claim. Vehicle-specific facts come only from public OEM documentation or field notes, never from memory or guesswork. A fact that cannot be verified is left out.",
  "Sources are summarized in our own words. OEM documents are cited, never copied.",
  "Field notes are scrubbed before submission: no names, emails, phone numbers, locations, plates, VINs or dates. Raw notes never enter the project.",
  "No wait times are ever given for airbag (SRS) or high-voltage systems. Follow the OEM emergency response guide; without one, treat the system as live.",
];

const IN_SCOPE: readonly string[] = [
  "Factory voids and cavities: body panels, pillars, rockers, quarter panels, bumpers and under-floor spaces.",
  "OEM storage compartments, such as under-floor bins, seat and console storage, frunks and bed storage.",
  "Non-destructive inspection: looking, lighting, mirrors, borescopes, and removing trim panels with hand tools.",
  "Signs of tampering, such as non-factory fasteners, tool marks, fresh sealant or adhesive, and mismatched trim.",
  "Safety hazards and caution guidance.",
];

const OUT_OF_SCOPE: readonly string[] = [
  "How to build, install or operate aftermarket hidden compartments.",
  "Concealment techniques, or anything that helps avoid detection.",
  "Defeating locks, immobilizers or security systems, and destructive entry.",
];

const PRIVACY_FACTS: readonly string[] = [
  "No accounts, sign-in, forms, cookies, analytics or tracking.",
  "Search runs on this device. What you type is never sent anywhere and is not saved.",
  "Your light or dark mode choice is saved in this browser.",
  "For offline use, this browser saves a copy of the whole reference on your first visit and replaces it at each data update. The copy is the same on every device, so it does not record which vehicles you looked at.",
  "Pages load nothing from other websites: the Content-Security-Policy blocks every other origin.",
];

const LINK_CLASS = "inline-flex min-h-11 items-center font-semibold text-accent underline";

/** A closed section, so the page opens short. Paper gets everything. */
function Section({ id, title, children }: { readonly id: string; readonly title: string; readonly children: ReactNode }) {
  return (
    <details className="print-open group/section rounded-2xl bg-surface">
      <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 px-5 [&::-webkit-details-marker]:hidden">
        <h2 id={id} className="text-lg font-bold">
          {title}
        </h2>
        <Chevron className="group-open/section:rotate-180" />
      </summary>
      <div className="space-y-3 px-5 pb-5 pt-1 print:px-0">
        <p className="hidden text-lg font-bold print:block">{title}</p>
        {children}
      </div>
    </details>
  );
}

function BulletList({ items }: { readonly items: readonly string[] }) {
  return (
    <ul className="list-disc space-y-2 pl-6 text-ink">
      {items.map((item) => (
        <li key={item}>{item}</li>
      ))}
    </ul>
  );
}

function Legend({ entries }: { readonly entries: ReadonlyArray<{ key: string; badge: ReactNode; meaning: string }> }) {
  return (
    <dl className="space-y-3">
      {entries.map(({ key, badge, meaning }) => (
        <div key={key} className="rounded-xl bg-raised p-4">
          <dt>{badge}</dt>
          <dd className="mt-2 text-ink">{meaning}</dd>
        </div>
      ))}
    </dl>
  );
}

function Organization() {
  return (
    <Section id="organization-heading" title="How the reference is organized">
      <p className="text-ink">
        <strong>Vehicle pages</strong> cover one model generation each. The drawing shows every spot documented for that vehicle
        and for its shared platform.
      </p>
      <p className="text-ink">
        <strong>Body-type guides</strong> show what is typical for a body type. Hybrid &amp; EV shows where high voltage usually runs.
      </p>
      {/* role="list": Safari drops list semantics when list-style is none. */}
      <ul role="list" className="flex flex-wrap gap-2" aria-label="Body-type guides">
        {BASELINE_IDS.map((id) => (
          <li key={id}>
            <Link href={baselineHref(id)} className={`${PILL_LINK_CLASS} bg-raised`}>
              {BODY_NAMES[id]}
            </Link>
          </li>
        ))}
      </ul>
      <p className="text-ink">
        When a model has no page, ClearSweep says so and points to the matching body-type guide. ClearSweep never shows another
        model&apos;s or generation&apos;s areas as if they applied.
      </p>
      <h3 className="pt-2 text-lg font-bold text-ink">Where a card comes from</h3>
      <Legend
        entries={ORIGINS.map((origin) => ({
          key: origin,
          badge: <Badge className={ORIGIN_BADGE_CLASS[origin]}>{ORIGIN_LABELS[origin]}</Badge>,
          meaning: ORIGIN_MEANINGS[origin],
        }))}
      />
    </Section>
  );
}

function Verification() {
  return (
    <Section id="verification-heading" title="Verification levels">
      <p className="text-ink">Every card says how its facts were verified, next to its source.</p>
      <Legend
        entries={VERIFICATION_LEVELS.map((level) => ({
          key: level,
          badge: <Badge className={NEUTRAL_BADGE_CLASS}>{VERIFICATION_LABELS[level]}</Badge>,
          meaning: LEVEL_MEANINGS[level],
        }))}
      />
    </Section>
  );
}

function Fact({ term, children }: { readonly term: string; readonly children: ReactNode }) {
  return (
    <div>
      <dt className="text-sm text-muted">{term}</dt>
      <dd className="text-lg font-semibold text-ink">{children}</dd>
    </div>
  );
}

function Coverage({ summary }: { readonly summary: CoverageSummary }) {
  return (
    <Section id="coverage-heading" title="Data version and coverage">
      <dl className="grid gap-4 rounded-xl bg-raised p-4 sm:grid-cols-2">
        <Fact term="Data version (build date + commit)">{DATA_VERSION}</Fact>
        <Fact term="Vehicle pages">{summary.profiles}</Fact>
        <Fact term="Shared platforms">{summary.platforms}</Fact>
        <Fact term="Body-type guides">{summary.baselines}</Fact>
        {VERIFICATION_LEVELS.map((level) => (
          <Fact key={level} term={`Inspection areas: ${VERIFICATION_LABELS[level]}`}>
            {summary.voidsByLevel[level]}
          </Fact>
        ))}
        <Fact term={`Vehicle pages due for re-review (not reviewed in ${REVIEW_INTERVAL_MONTHS} months)`}>{summary.profilesDueForReview}</Fact>
      </dl>
      <p className="text-muted">
        Counts are taken when this data version is built. Each vehicle page shows the date it was last reviewed.
      </p>
    </Section>
  );
}

function Scope() {
  return (
    <Section id="scope-heading" title="What ClearSweep covers">
      <h3 className="text-lg font-bold text-ink">In scope</h3>
      <BulletList items={IN_SCOPE} />
      <h3 className="text-lg font-bold text-ink">Never included</h3>
      <BulletList items={OUT_OF_SCOPE} />
    </Section>
  );
}

function LicensesAndContributing() {
  return (
    <Section id="licenses-heading" title="Licenses and contributing">
      <ul className="list-disc space-y-2 pl-6 text-ink">
        <li>Code: MIT License.</li>
        <li>
          Content (the vehicle data):{" "}
          <a href="https://creativecommons.org/licenses/by-sa/4.0/" className={`print-url ${LINK_CLASS}`} rel="noopener noreferrer" target="_blank">
            CC BY-SA 4.0<span className="sr-only"> (opens in a new tab)</span>
          </a>
          . Reuse it with attribution and share changes under the same license.
        </li>
      </ul>
      <p className="text-ink">
        Corrections and new sources are welcome as GitHub pull requests that edit the content files. Each pull request covers one
        vehicle generation or platform, lists every source and how it was checked, and must pass the same validation as the build.
        Never include personal information: names, emails, phone numbers, locations, plates or VINs.
      </p>
    </Section>
  );
}

export default function AboutPage() {
  const summary = summarizeCoverage(getContent(), new Date().toISOString().slice(0, 10));

  return (
    <main className="mx-auto max-w-3xl space-y-3 px-3.5 pb-8 pt-3 sm:px-5">
      <header className="space-y-3 pb-3">
        <h1 className="text-[clamp(1.75rem,4vw,2.5rem)] font-bold leading-none tracking-tight">About ClearSweep</h1>
        <p className="text-lg">
          Factory storage and voids in US and Canada market vehicles, drawn in place. Free, open source and read-only.
        </p>
        <p className="text-muted">{DISCLAIMER}</p>
      </header>
      <Organization />
      <Verification />
      <Section id="sourcing-heading" title="Sourcing policy">
        <h3 className="text-lg font-bold text-ink">Checked automatically on every build</h3>
        <BulletList items={BUILD_CHECKS} />
        <h3 className="text-lg font-bold text-ink">Checked by reviewers</h3>
        <BulletList items={REVIEW_RULES} />
      </Section>
      <Coverage summary={summary} />
      <Scope />
      <Section id="privacy-heading" title="Privacy and offline use">
        <BulletList items={PRIVACY_FACTS} />
      </Section>
      <LicensesAndContributing />
    </main>
  );
}
