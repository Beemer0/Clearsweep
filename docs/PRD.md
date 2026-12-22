# ClearSweep — Product Requirements Document

| | |
|---|---|
| Status | Draft v0.1, for maintainer review |
| Date | 2026-12-07 |
| Related | [SCHEMA.md](SCHEMA.md) · [CLAUDE.md](../CLAUDE.md) |

## 1. Summary

ClearSweep is a free, open-source, read-only web app: a technical training reference of factory vehicle voids, OEM storage compartments, and safety-aware inspection guides. It shows where voids and compartments are, how to inspect them without damage, and what can hurt you while doing it.

It is a 100% static site with no server, no accounts and no tracking. Users find a vehicle with fuzzy search or a Make → Model → Year picker. They then see an interactive SVG zone schematic and scannable cards that lead with safety hazards. When ClearSweep has no verified profile for a vehicle, it says so and falls back to a Universal Body-Type Baseline, so every search is useful from day one.

## 2. Problem

- Vehicle anatomy knowledge for inspections is scattered across paid courses, PDFs, slide decks and individual experience.
- Modern vehicles hide serious hazards behind trim: airbag (SRS) wiring and modules, high-voltage EV and hybrid systems, fuel lines, unfinished sheet metal, and blind spaces where sharps may be hidden.
- Inspections often happen in poor light, on a phone or a laptop, with gloves on and a weak signal.
- Unverified tips spread easily. A wrong location wastes time; a wrong or missing hazard note can injure someone.

## 3. Goals

1. Reach guidance for any vehicle in ≤ 3 taps or one search query.
2. Show safety hazards before any inspection instruction, every time.
3. Make every vehicle-specific fact traceable to a cited source, with a visible verification level.
4. Be useful on day one with zero vehicle profiles, through six Universal Body-Type Baselines.
5. Work in the field: dark by default, glove-friendly, laptop and phone layouts, printable, offline.
6. Stay free, open and private: no accounts, no tracking, no data leaving the device.

## 4. Non-goals

- VIN decoding, plate lookup, barcode/QR scanning, or any camera or device permission.
- Photos, image uploads, or user-generated media.
- Accounts, logins, submission forms, comments, ratings, or in-app contribution. Contributions happen through GitHub pull requests.
- Analytics, telemetry, or tracking of any kind.
- Content on building, installing or activating aftermarket compartments ("traps"), concealment techniques, or defeating locks and security systems.
- Vehicles outside the US & Canada market (v1).
- Record-keeping or report writing for real inspections.

## 5. Users and context

| Persona | Need | Context |
|---|---|---|
| Vehicle technician or inspector | Quick, safe orientation on an unfamiliar vehicle | Poor light, phone or laptop, gloves |
| Inspection specialist | Per-zone detail, tamper indicators, platform knowledge | Laptop, longer inspections |
| Instructor | Baselines and printable field sheets for teaching | Classroom, printer |

**Devices:** laptops (often touchscreen, 1366×768 and up, sometimes mounted at an angle), phones (375 px wide and up), desktops.
**Connectivity:** unreliable. The app must work offline after the first visit.

## 6. Product principles (non-negotiable)

1. **Static and browser-only.** Next.js static export. No backend, database or API keys.
2. **Open and read-only.** No login, accounts, forms, tracking, cookies or personal data (PII).
3. **No VIN lookup.** Discovery by search, picker and body-type guides only.
4. **No photos.** SVG schematics and text cards only.
5. **Honest coverage.** Never imply a verified profile exists when it does not.
6. **Verified or absent.** Vehicle-specific facts come only from cited sources, never from memory or guesswork. Every void carries a `source` and a `verificationLevel`: `oem_documented`, `general_anatomy` or `community_verified`.
7. **Hazards first.** Every void declares `safetyHazards` from `none_noted`, `srs_airbag_wiring`, `ev_high_voltage`, `fuel_lines`, `sharp_sheet_metal`, `blind_reach_sharps`, `hot_components`, and they are the first thing on every card.
8. **Six standard zones**, mapped 1:1 to SVG schematic regions: `engine_bay_firewall`, `dash_console`, `cabin_seats_floor`, `doors_pillars_rockers`, `cargo_trunk_quarters`, `undercarriage_bumpers`.
9. **Field ergonomics.** Dark by default, ≥ 44 px targets, split-pane and stacked layouts, print sheet, offline.

## 7. Content scope and disclaimer

**In scope**
- Factory voids and cavities: body panels, pillars, rockers, quarter panels, bumpers, under-floor spaces.
- OEM storage compartments: under-floor bins, seat storage, console and dash compartments, frunks, bed storage.
- Non-destructive inspection guidance: visual check, light, inspection mirror, borescope, and trim-tool access where the OEM documents it.
- Tamper indicators: non-factory fasteners, tool marks, fresh sealant or adhesive, mismatched carpet or trim, non-factory wiring, asymmetry with the opposite side.
- Safety hazards and caution guidance.

**Out of scope** (rejected in review, never generated)
- How to build, install or activate aftermarket hidden compartments.
- Concealment techniques, or advice that would help anyone avoid detection.
- Defeating locks, immobilizers or security systems. Destructive entry methods.

**Disclaimer** (in the footer, on the About page and on every printed sheet)
> ClearSweep is a technical training and vehicle anatomy reference. Verify vehicle-specific details against the cited OEM documentation, and consult a qualified technician when in doubt.

## 8. Knowledge model

### Layer 1: Universal Body-Type Baselines
Six baselines: `sedan`, `suv`, `pickup`, `minivan`, `cargo_van`, `ev_hybrid`. Each covers all six zones with general vehicle anatomy (`verificationLevel: general_anatomy`), and each still cites a real source.

`ev_hybrid` is a powertrain **overlay**. It has its own guide page, and it is added alongside the body-type baseline for any vehicle whose `powertrains` include `Hybrid` or `EV`.

### Layer 2: Platforms and vehicle generation profiles
- **Platforms** (`content/platforms/`): voids shared by vehicles built on the same platform, written once and referenced by profiles.
- **Vehicle generation profiles** (`content/vehicles/<make>/<model>/<years>-<gen>.json`): one file per model generation. Each tracks `powertrains` (`ICE`, `Hybrid`, `EV`), optionally references a platform, and adds vehicle-specific voids. Only `oem_documented` and `community_verified` voids are allowed. The profile's identity facts (generation, model years, powertrains, platform) must cite OEM sources.

### Registry
`content/registry/makes.json` lists US/Canada makes and models with a default body type and search aliases, but no years or generations. It lets search and the picker recognize a model that has no profile yet and send the reader to the right baseline.

### What the reader sees

| Situation | Display |
|---|---|
| Model and generation have a profile | Profile page: schematic, vehicle and platform voids, baseline fallback in any empty zone |
| Model is in the registry, no profile | "No verified profile for <Make Model> yet." + link to the <body type> baseline + "If you see orange high-voltage cables or EV/hybrid badging, also use the EV/Hybrid guide." (search shows this reminder once, above the results, whenever any listed model has no profile) |
| Model has profiles, but not for the chosen year | "No verified profile for <year>. Profiles exist for <ranges>." + baseline link |
| Nothing matches | Body-type chooser, "What does the vehicle look like?", with six tiles |
| Any profile page | Model-specific and shared-platform cards first, then the inherited body-type baseline cards, each tagged "Body-Type Baseline" (a toggle hides them) |

## 9. Functional requirements

Each requirement lists its acceptance criteria (AC).

### FR-1 Instant fuzzy search
- Search box on the home page and in the header of every page.
- AC: Matches make, model, aliases, generation label and code. `chevy` → Chevrolet; `f150`, `F-150`, `f 150` → F-150; `crv` → CR-V (registry aliases plus normalization, see SCHEMA §8).
- AC: A 4-digit model year in the query (`2019 crv`) narrows results to the generation covering that year, or shows the "no profile for that year" state.
- AC: Tolerates one typo in words of 5+ characters (`silverdo` finds Silverado).
- AC: Results update within 50 ms of a keystroke on a mid-range phone once the index is loaded. The search data ships inside the home page (built at build time), so it works offline with the page.
- AC: Each result is labeled as a verified profile, a model without a profile, a make, or a body-type guide.
- AC: With text in the box, a Clear button (at least 44 px) empties it and returns focus to it. Down and Up move a visible highlight through the results that open a page (wrapping at both ends, announced through the box's `aria-activedescendant` and the status line); Enter opens the highlighted result, or the first one when none is highlighted. Typing and Escape drop the highlight.
- AC: Queries never leave the device and are never stored.

### FR-2 Cascading picker (Make → Model → Year/Generation)
- AC: Three steps; every option ≥ 44 px; operable by keyboard and screen reader.
- AC: The model step lists every registry model for the make and marks models without profiles as "no profile yet".
- AC: The year step lists generations with their year ranges; choosing a year resolves to its generation.
- AC: A model with no profile skips the year step and shows the no-profile state with the baseline link.

### FR-3 Universal Body-Type Guides
- AC: The home page shows six tiles (Sedan, SUV, Pickup, Minivan, Cargo van, EV/Hybrid) with SVG silhouettes.
- AC: Each guide page has the zone schematic, zone overviews, and baseline void cards for all six zones.

### FR-4 Vehicle profile page
- AC: A profile whose own and platform voids all have a pin (SCHEMA §4.3) uses the **pinned page** below. So far that is the Ford Maverick, on trial; every other profile uses the page described here.
- AC: Header shows make, model, generation label, model-year range, body type, powertrains, platform (if any), `lastReviewed` date, and the profile's identity sources. A profile on a shared platform links to the other profiles on it ("Also on this platform", 44 px links).
- AC: The "Before you start" panel (FR-7) sits above the schematic.
- AC: A powertrain toggle appears when a profile has more than one powertrain; voids that do not apply to the selected powertrain are hidden.
- AC: Interactive zone schematic + zone chips. Selecting a zone shows its cards. Zones deep-link with `#zone-<zoneId>` and cards with `#<void-id>`.
- AC: Filters: a "Find on this page" keyword box (every whitespace-separated term must appear, ignoring case, in a card's title, summary, location, inspection steps, normal or anomaly indicators, or safety note; Clear button; counted as an active filter; emptied by Reset filters), zone, category (OEM Storage, OEM Cavity, Common Inspection Area), No tools only, Safety alerts only. Below `lg` they sit in a collapsed "Filter inspection areas" disclosure (at least 44 px tall) that counts active filters; the schematic stays visible above it. From `lg` up they are always shown.
- AC: A live count reads "Showing N of M inspection areas (X model-specific · Y baseline)." A "Back to diagram" link (44 px, not printed) follows the last zone.
- AC: Inherited body-type baseline cards follow the model-specific and platform cards, tagged "Body-Type Baseline"; a toggle shows or hides them.
- AC: When `Hybrid` or `EV` is selected, the `ev_hybrid` overlay cards appear in their zones and a high-voltage alert strip tops each affected zone. When `ICE` is selected, every overlay card and the schematic's high-voltage band are hidden. The front trunk card applies to `EV` only.

**Pinned page.** The same facts, warnings and sources, with the detail one press away.
- AC: On screen, from the top: title, body type and `lastReviewed`; the "Before you start" panel in its compact form (FR-7); a powertrain choice (All, Engine only, Hybrid, Electric) when there is more than one; the schematic with numbered pins (FR-5); "On this model", one closed row per model-specific or platform void, numbered like its pin.
- AC: A closed row shows the pin's short name and every hazard of that void (short labels, icon + text, most severe first). Opening it shows the card (FR-6).
- AC: Below the rows, each closed until pressed: the filters; "General guidance", with the inherited body-type and overlay cards by zone; "About this profile", with the generation, powertrains, platform and identity sources.
- AC: Rows and sections are native `<details>`: they open without JavaScript, and the browser's own page search finds text in them.
- AC: Following `#<void-id>`, or pressing a pin, opens every closed part around the card and stops with the whole row below the header. `#zone-<zoneId>` narrows the page to that zone. A search or a zone opens the general guidance, so a match is never hidden in a closed section.
- AC: The live count shows only while a filter is active (screen readers always have it), next to a "Show all" button.

### FR-5 Interactive SVG zone schematic
- AC: One reusable top-down schematic per body type (sedan, SUV, pickup, minivan, cargo van). `ev_hybrid` uses the vehicle's body schematic plus a high-voltage overlay band.
- AC: Exactly six regions, one per zone. Each is focusable, has an accessible name, toggles with Enter/Space, and shows its selected state with outline + fill + text, not color alone.
- AC: Hit areas are ≥ 44 px at every supported width. The schematic is labeled "Schematic — not to scale".
- AC: Each zone shows a card count, a one-word label, and a marker for its most severe hazard: a solid triangle for a danger hazard (high voltage, airbag/SRS, fuel), an outline triangle for a caution. The zone's accessible name names the hazard and contains the visible label.
- AC: On a pinned page the schematic shows a numbered pin per model-specific void instead of zone counts and markers; the six zones stay buttons. Pins are numbered front to rear, sit above (passenger side) and below the vehicle, and point to their spot with a line. Each is a `#<void-id>` link, at least 44 px at 320 px wide, clear of the others, with a hazard marker; its accessible name gives its number, name and hazards.
- AC: A pin's side comes only from the cited sources. When they do not state one, the pin is dashed, and its caption, accessible name and card say so. Seat outlines are decoration, and a rear seat is drawn only when a void is pinned to it.

### FR-6 Void cards and hazard display
- AC: Card order: **hazard banner** → title, zone, verification badge → location summary → access level → inspection steps → tamper indicators → source citation.
- AC: On a pinned page the card opens under its row, which already carries the title. It starts with the same hazard banner, then location, summary, access and inspection steps. "Normal look and signs of tampering" and "Sources" (with the verification level in its title, and the origin, category and zone badges inside) are one press further. Print has them in the order above, all open.
- AC: The hazard banner lists every hazard by severity, each with icon + label + standard caution text. `none_noted` reads "No specific hazard documented. Use standard precautions." It never says "safe".
- AC: The verification badge distinguishes `oem_documented`, `community_verified` and `general_anatomy` with text, not only color.
- AC: An origin tag tells the reader where the card comes from: Vehicle, Platform, Universal (body type), or EV/Hybrid overlay.
- AC: The source line shows type, title, publisher, reference/section, URL (if any) and the date it was checked.
- AC: Within a zone, cards sort by access level (least intrusive first), then by title.
- AC: Each card has a Copy link control (at least 44 px, not printed): a real `#<void-id>` anchor, so it works without JavaScript and from the context menu, which on a plain click or tap also copies the card's full URL and reads "Copied" for about two seconds.

### FR-7 "Before you start" safety panel
- AC: Shown on every profile and guide page, and on print. Content: identify the powertrain (orange high-voltage cabling means EV or hybrid); treat SRS and high-voltage systems as live unless the OEM emergency response guide says otherwise; wear cut-resistant gloves; look before you reach.
- AC: Collapsible on screen after first view in a session (in-memory only, nothing persisted). Always expanded in print.
- AC: On a pinned page it starts closed, with one line in place of the list ("Gloves on. Look before you reach. Treat airbags and high voltage as live."). The high-voltage warning always shows. Opening or closing it there does not change how it starts on other pages. Without JavaScript the full list shows.

### FR-8 No-profile honesty
- AC: Implements the "What the reader sees" table in §8 exactly. Never shows another generation's or another model's voids as if they applied.

### FR-9 About and data-integrity page
- AC: Explains the two-layer model, verification levels, sourcing policy, content scope, disclaimer, licenses (MIT for code, CC BY-SA 4.0 for `/content`), and how to contribute through a GitHub pull request.
- AC: Shows the data version (content build date + commit) and counts: profiles, platforms, voids by verification level, and profiles due for re-review.

### FR-10 Theme
- AC: Dark mode by default, regardless of OS preference. Light-mode toggle in the header. The choice is stored in `localStorage` only. No flash of the wrong theme on load.
- AC: Body text contrast ≥ 7:1 in dark mode; ≥ 4.5:1 everywhere.
- AC: Surfaces are glass over a blueprint backdrop (a colour wash and a faint drafting grid). Hazard, warn and danger surfaces stay fully opaque in both themes.
- AC: Readers who set `prefers-reduced-transparency: reduce`, and engines without `backdrop-filter`, get opaque surfaces with no blur. Printing resets the glass tokens to flat white and drops the backdrop.

### FR-11 Print field sheet
- AC: Printing a profile or guide page gives a clean, black-on-white sheet: header (vehicle, generation, powertrains), "Before you start" panel, grayscale schematic with zone labels, **all zones expanded**, every card with its hazards boxed at the top, source citations, disclaimer, and a footer with data version, print date and page URL ("Printed <YYYY-MM-DD> · <URL>", local date, filled in by the browser and refreshed just before printing).
- AC: Everything a pinned page keeps closed prints open: every card, its tampering signs and sources, the general guidance and the profile's facts, whatever is open or filtered on screen, and the schematic prints every pin and the high-voltage band.
- AC: No navigation, search, toggles or buttons in print. Zones avoid splitting across pages where possible.

### FR-12 Offline (installable PWA)
- AC: Web app manifest + hand-written service worker. After one online visit, every exported page, the search index, and static assets work offline.
- AC: The worker saves the whole export when it installs and never caches a page because it was opened, so the offline copy is identical on every device and records nothing about which vehicles were viewed.
- AC: The footer shows "Data as of <date> (UTC)" from the build (the build date is in UTC, so it can differ by a day from the local "Printed" date). When a newer build is available, a non-blocking "Update available — reload" prompt appears.
- AC: An understated footer line (screen only, worked out in the browser, nothing stored) reports offline readiness and updates live: "Saving offline copy…" while the first worker installs, "Available offline." once a worker is active or controls the page, and "Offline — using saved copy." (or "Offline." with no worker) when the connection drops.
- AC: No background sync, push notifications, or other permissions.

### FR-13 Accessibility and input
- AC: Fully keyboard operable; visible focus rings; skip-to-content link; landmarks; reduced motion respected.
- AC: Every interactive target ≥ 44×44 px. Works with gloves on touchscreen laptops; no hover-only interactions.

## 10. Non-functional requirements

| Area | Requirement |
|---|---|
| Architecture | Next.js App Router static export (`output: "export"`, `images: { unoptimized: true }`, `trailingSlash: true`). Deployable to any static host; `basePath` configurable by env |
| Stack | TypeScript `strict: true`, Tailwind CSS, Zod, MiniSearch, Vitest; Playwright dev-only |
| Performance | Lighthouse mobile ≥ 95 for Performance, Accessibility and Best Practices. First-load JS ≤ ~150 KB gzipped per route, except vehicle profile pages at ≤ ~160 KB: they carry the six bundled baselines (about 12 KB gzipped) instead of a copy in every page's HTML. While the classic and pinned vehicle pages exist side by side, each vehicle page loads both and measures about 166 KB; dropping one design brings that back under the limit. The Next.js and React runtime alone is about 138 KB. First-load JS is the gzipped size of the scripts a page loads, without the `noModule` polyfill that modern browsers skip. Search data embedded in the home page; the search engine loads on first use |
| Accessibility | WCAG 2.2 AA minimum; AAA contrast for body text in dark mode |
| Privacy | Zero third-party requests, cookies, analytics or fingerprinting. Only the theme is stored, in `localStorage` |
| Security | CSP via `<meta>`, written into every exported page after the build: `default-src 'self'`, inline scripts allowed only by per-page SHA-256 hash, `object-src 'none'`, `frame-src 'none'`, `base-uri 'self'`, `form-action 'none'`. Hosts that can send headers should add `frame-ancestors 'none'`. No `dangerouslySetInnerHTML`; all content renders as text |
| Browsers | Chrome and Edge (last 2 versions), Safari and iOS Safari 16+, Firefox ESR |
| Reliability | The build fails on any invalid content, so invalid content can never reach the site |
| Localization | US English and US terminology. Imperial units, with metric alongside when the OEM source gives it |
| Licensing | Code: MIT. `/content` data: CC BY-SA 4.0. Citations reference OEM documents; they never copy them |

## 11. Content operations

**Authoring.** Content changes arrive only as GitHub pull requests that edit JSON under `content/`. CI runs Zod validation and the full test suite. Authors check every OEM quote against its cited page before writing a card, with the dev-only tools in [CONTENT-WORKFLOW.md](CONTENT-WORKFLOW.md); downloads and quotes stay local.

**Verification levels**
- `oem_documented`: stated in public OEM documentation (owner's manual, service or body-repair manual, emergency response guide, official press material). The citation identifies the document and a section/page or URL.
- `community_verified`: confirmed in the field and supplied by the maintainer from a scrubbed note with an opaque note id. Requires maintainer review.
- `general_anatomy`: construction common to a body type. **Baselines only.**

**Citation rules.** Never quote OEM documents at length; summarize in our own words. Cite type, title, publisher, reference and access date. HTTPS URLs only.

**Personal-data scrubbing.** Raw field notes never enter the repository. No names, emails, phone numbers, locations, plates, VINs or dates.

**Review checklist (every content PR)**
- [ ] Every void has `source`, `verificationLevel` and `safetyHazards`
- [ ] Every source is real, identifiable, and actually supports the claim
- [ ] Profile identity facts (generation, years, powertrains, platform) are backed by `identitySources`
- [ ] No fastener or tool sizes unless `oem_documented`
- [ ] Within content scope: no concealment, build or defeat instructions
- [ ] No personal data (PII)
- [ ] Hazards checked against the OEM emergency response guide where one exists
- [ ] `lastVerified` and `lastReviewed` dates updated

**Freshness.** Profiles show `lastReviewed`. Profiles not reviewed in 24 months are counted as "due for re-review" on the About page.

## 12. Success metrics (no tracking)

ClearSweep collects no usage data, so success is measured from the repository and the build:
- **Coverage:** number of vehicle generation profiles and platforms; share of top-selling US/Canada models with a profile.
- **Integrity:** share of profile and platform voids that are `oem_documented`; zero validation failures on `main`.
- **Quality:** Lighthouse and axe results in CI; Playwright pass rate.
- **Community:** GitHub issues and pull requests (accuracy reports, new sources).

## 13. Milestones

| Milestone | Scope | Exit criteria |
|---|---|---|
| M0 Planning | CLAUDE.md, PRD, SCHEMA | Approved by the maintainer |
| M1 Foundation | Scaffold, config, Zod schemas, content loaders, validation suite, CI | `build` exports to `out/`; the suite enforces every rule in SCHEMA §10 |
| M2 Baselines | Six baseline files (from maintainer-supplied sources), five body schematics + HV overlay, void cards, hazard banner, guide pages, theme | FR-3, FR-5, FR-6, FR-7, FR-10 pass |
| M3 Discovery | Registry, search index, search UI, picker, no-profile flow, home page | FR-1, FR-2, FR-8 pass |
| M4 Profiles | Platform and vehicle pipeline, resolver, profile page, About page, first profiles from maintainer-supplied OEM sources | FR-4, FR-9 pass |
| M5 Field polish | Print field sheet, accessibility pass, Playwright E2E suite | FR-11, FR-13 pass; Lighthouse targets met |
| M6 Offline | Manifest, service worker, data-version stamp, update prompt | FR-12 passes, including the offline-reload E2E |
| v1.0 | Release | All FRs met; docs current |

## 14. Risks and mitigations

| Risk | Mitigation |
|---|---|
| Inaccurate vehicle facts | Verified-or-absent rule; Zod-enforced source and verification level; review checklist; visible citations |
| Content misused for concealment | Scope limited to factory anatomy and detection; no concealment, build or defeat content; out-of-scope PRs rejected |
| Injury during an inspection | Hazards first on every card; "Before you start" panel; conservative caution copy; no invented wait times |
| Guidance applied beyond its sources | Disclaimer in app and print: verify against the cited OEM documentation and consult a qualified technician |
| Stale data, especially in offline caches | `lastReviewed`, data-version stamp, update prompt, 24-month re-review flag |
| Schematic read as exact | Generic silhouettes labeled "not to scale"; text cards carry the precise location |
| Accidental data collection | No forms or analytics; CSP blocks third-party origins; only the theme is stored; review checklist |

## 15. Open questions

1. ~~Hosting target (GitHub Pages, Cloudflare Pages, Netlify) and project domain.~~ **Resolved:** GitHub Pages, at https://beemer0.github.io/Clearsweep/. `.github/workflows/pages.yml` builds and deploys it on every push to `main`. No custom domain is set up.
2. Who reviews `community_verified` entries, and do hazard changes need a second reviewer?
3. Which sources will back the six baselines (M2), and which models come first in M4? Both depend on the documents the maintainer can supply.
