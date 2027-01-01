# ClearSweep — Product Requirements Document

| | |
|---|---|
| Status | v0.2: one drawing and one short card at a time |
| Date | 2026-12-25 |
| Related | [SCHEMA.md](SCHEMA.md) · [CLAUDE.md](../CLAUDE.md) |

## 1. Summary

ClearSweep is a free, open-source, read-only web app: a technical training reference of factory vehicle voids, OEM storage compartments, and safety-aware inspection guides. It shows where voids and compartments are, how to inspect them without damage, and what can hurt you while doing it.

It is a 100% static site with no server, no accounts and no tracking. Users find a vehicle with fuzzy search, a body type or a make. They then see a drawing of the vehicle with every documented spot named in place, and one short card for the spot they choose: a warning line if it needs one, and how to open it. When ClearSweep has no verified profile for a vehicle, it says so and falls back to a Universal Body-Type Baseline, so every search is useful from day one.

## 2. Problem

- Vehicle anatomy knowledge for inspections is scattered across paid courses, PDFs, slide decks and individual experience.
- Modern vehicles hide serious hazards behind trim: airbag (SRS) wiring and modules, high-voltage EV and hybrid systems, fuel lines, unfinished sheet metal, and blind spaces where sharps may be hidden.
- Inspections often happen in poor light, on a phone or a laptop, with gloves on and a weak signal.
- Unverified tips spread easily. A wrong location wastes time; a wrong or missing hazard note can injure someone.

## 3. Goals

1. Reach guidance for any vehicle in ≤ 3 taps or one search query.
2. Say what can hurt you before how to open it, in one short line, and only where it matters: airbags, high voltage, fuel and hot parts. The printed sheet gives every hazard in full.
3. Make every vehicle-specific fact traceable to a cited source, with a visible verification level.
4. Be useful on day one with zero vehicle profiles, through six Universal Body-Type Baselines.
5. Read at a glance: a name, a line and a drawing first; everything else one press away.
6. Work in the field: dark by default, glove-friendly, laptop and phone layouts, printable, offline.
7. Stay free, open and private: no accounts, no tracking, no data leaving the device.

## 4. Non-goals

- VIN decoding, plate lookup, barcode/QR scanning, or any camera or device permission.
- Photos, image uploads, or user-generated media.
- Accounts, logins, submission forms, comments, ratings, or in-app contribution. Contributions happen through GitHub pull requests.
- Analytics, telemetry, or tracking of any kind.
- Content on building, installing or activating aftermarket compartments ("traps"), concealment techniques, or defeating locks and security systems.
- Vehicles outside the US & Canada market (v1).
- Languages other than English (v1). Canadian French (`fr-CA`) is deferred to a milestone after v1 (§10).
- Record-keeping or report writing for real inspections.

## 5. Users and context

| Persona | Need | Context |
|---|---|---|
| Vehicle technician or inspector | Quick, safe orientation on an unfamiliar vehicle | Poor light, phone or laptop, gloves |
| Inspection specialist | Every spot of a vehicle, tamper indicators, platform knowledge | Laptop, longer inspections |
| Instructor | Baselines and printable field sheets for teaching | Classroom, printer |

**Devices:** laptops (often touchscreen, 1366×768 and up, sometimes mounted at an angle), phones (375 px wide and up), desktops.
**Connectivity:** unreliable. The app must work offline after the first visit.

## 6. Product principles (non-negotiable)

1. **Static and browser-only.** Next.js static export. No backend, database or API keys.
2. **Open and read-only.** No login, accounts, forms, tracking, cookies or personal data (PII).
3. **No VIN lookup.** Discovery by search, body type, make and body-type guides only.
4. **No photos.** SVG drawings and text cards only.
5. **Honest coverage.** Never imply a verified profile exists when it does not.
6. **Verified or absent.** Vehicle-specific facts come only from cited sources, never from memory or guesswork. Every void carries a `source` and a `verificationLevel`: `oem_documented`, `general_anatomy` or `community_verified`.
7. **Hazards first.** Every void declares `safetyHazards` from `none_noted`, `srs_airbag_wiring`, `ev_high_voltage`, `fuel_lines`, `sharp_sheet_metal`, `blind_reach_sharps`, `hot_components`. On screen a card starts with one short line, only for airbags, high voltage, fuel lines and hot parts. On paper a card starts with every hazard in full.
8. **Six standard zones**, mapped 1:1 to groups in the SVG drawing: `engine_bay_firewall`, `dash_console`, `cabin_seats_floor`, `doors_pillars_rockers`, `cargo_trunk_quarters`, `undercarriage_bumpers`.
9. **Field ergonomics.** Dark by default, ≥ 44 px targets, laptop and phone layouts, print sheet, offline.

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

**Disclaimer** (on the About page and on every printed sheet; the footer on screen has the short form, "Training reference. Check the vehicle's own manual.")
> ClearSweep is a technical training and vehicle anatomy reference. Verify vehicle-specific details against the cited OEM documentation, and consult a qualified technician when in doubt.

## 8. Knowledge model

### Layer 1: Universal Body-Type Baselines
Six baselines: `sedan`, `suv`, `pickup`, `minivan`, `cargo_van`, `ev_hybrid`. Each covers all six zones with general vehicle anatomy (`verificationLevel: general_anatomy`), and each still cites a real source.

`ev_hybrid` is a powertrain **overlay**. It has its own guide page. A vehicle page links the body-type guide, and this one too when its `powertrains` include `Hybrid` or `EV`; the printed sheet includes the cards of both.

### Layer 2: Platforms and vehicle generation profiles
- **Platforms** (`content/platforms/`): voids shared by vehicles built on the same platform, written once and referenced by profiles.
- **Vehicle generation profiles** (`content/vehicles/<make>/<model>/<years>-<gen>.json`): one file per model generation. Each tracks `powertrains` (`ICE`, `Hybrid`, `EV`), optionally references a platform, and adds vehicle-specific voids. Only `oem_documented` and `community_verified` voids are allowed. The profile's identity facts (generation, model years, powertrains, platform) must cite OEM sources.

### Registry
`content/registry/makes.json` lists US/Canada makes and models with a default body type and search aliases, but no years or generations. It lets search and the make lists recognize a model that has no profile yet and send the reader to the right baseline.

### What the reader sees

| Situation | Display |
|---|---|
| Model and generation have a profile | Vehicle page: the drawing with every vehicle and platform void, one card at a time, and a link to the typical layout |
| Model is in the registry, no profile | "<Make Model> No page yet." + link "Typical <body type> layout". Search adds one line below the results: "Hybrid or electric? See where high voltage runs". A make's list ends with "No page yet. Typical layout instead:" and its other models |
| Model has profiles, but not for the chosen year | "No page for <year>. We have <ranges>." + link "Typical <body type> layout" |
| Nothing matches | "No page for that yet. Pick a body type below for the typical layout.", above the six body types |
| Any vehicle page | Only voids documented for that vehicle or its platform are on the drawing. General guidance is never mixed in: it is a separate page, and a separate part of the printed sheet, titled "General guidance" |

## 9. Functional requirements

Each requirement lists its acceptance criteria (AC).

### FR-1 Instant fuzzy search
- Search box at the top of the home page; every other page has a search button in its header that goes there.
- AC: Matches make, model, aliases, generation label and code. `chevy` → Chevrolet; `f150`, `F-150`, `f 150` → F-150; `crv` → CR-V (registry aliases plus normalization, see SCHEMA §8).
- AC: A 4-digit model year in the query (`2019 crv`) narrows results to the generation covering that year, or says there is no page for that year.
- AC: Tolerates one typo in words of 5+ characters (`silverdo` finds Silverado).
- AC: Results update within 50 ms of a keystroke on a mid-range phone once the index is loaded. The search data ships inside the home page (built at build time), so it works offline with the page.
- AC: Generations of one model are listed newest first, in the results and in the home page lists.
- AC: Each result is one line: a vehicle with its years, a model with "No page yet." and the typical layout, a make with its number of models, or a body-type guide.
- AC: With text in the box, a Clear button (at least 44 px) empties it and returns focus to it. Down and Up move a visible highlight through the results that can be chosen (wrapping at both ends, announced through the box's `aria-activedescendant` and the status line); Enter chooses the highlighted result, or the first one when none is highlighted. Typing and Escape drop the highlight.
- AC: Text typed before the page's script has loaded is kept and searched.
- AC: Queries never leave the device and are never stored.

### FR-2 Browse by body type or make
- AC: Below the search box, six parked vehicles (Sedan, SUV, Pickup, Minivan, Van, Hybrid & EV) and every make in the registry. Pressing one lists its vehicles below, with their years, and moves to the list; pressing it again closes it. Every option ≥ 44 px, operable by keyboard and screen reader.
- AC: A body type's list starts with its typical layout (FR-3). "Hybrid & EV" lists every vehicle sold with a hybrid or electric powertrain.
- AC: A make's list ends with its registry models that have no profile, under "No page yet. Typical layout instead:".
- AC: The choice is in the address (`/#suv`, `/#make-ford`) and nowhere else, so Back from a vehicle returns to the same list. A choice pressed while the page is still loading moves to its list too.
- AC: Every vehicle and guide link is in the exported HTML. Without scripting the whole list shows.

### FR-3 Universal Body-Type Guides
- AC: Each of the six guides is a page like a vehicle's (FR-4 to FR-6): the drawing with every baseline void named, one card at a time.
- AC: It is titled "Typical layout", and the line under the drawing says "Typical spots, not a specific model. Not to scale."

### FR-4 Vehicle page
- AC: On screen, from the top: name and years, a print button and, when the vehicle comes with more than one powertrain, a choice of All, Gas, Hybrid or Electric; the drawing (FR-5) with the card of one spot (FR-6), beside it from `lg` up, otherwise at the bottom of the screen; links to the model's other generations, if it has any, and to the typical layouts; "About this page", closed.
- AC: A card is open from the start: the glove compartment, else another spot in the dash, else the first from the front.
- AC: Choosing a spot replaces the card, on screens of every size without losing the drawing. Its Previous and Next arrows go through the spots in order and wrap. While a name in the list has the focus, the keys `[` and `]` do the same, without Ctrl, Alt or Cmd, and the focus goes to the new name. Anywhere else on the page they do nothing (WCAG 2.1.4).
- AC: The chosen spot is in the address (`#<void-id>`), so copying the address copies a link to it. The card's Copy link button (44 px, beside its arrows) does the same for the installed app, which shows no address; it confirms for two seconds, or says it could not. Following `#<void-id>` opens that card; `#zone-<zoneId>` opens the first spot in that zone. Nothing is stored.
- AC: Choosing a powertrain takes the spots that do not apply off the screen. The printed sheet keeps them.
- AC: When a model has more than one profile, "Other years" under the drawing links straight to each of the others, newest first: 44 px links that show only the years, and name the vehicle too for a screen reader. "About this page" lists them again ("Other generations"), and that list prints. Another generation's spots are never shown on this page (FR-8).
- AC: "About this page" has the generation label, model-year range, powertrains, platform (if any), `lastReviewed` and identity sources. A profile on a shared platform links there to the other profiles on it ("Also on this platform", 44 px links).
- AC: Every card is in the exported HTML, and names and warnings work as links before the page's script has loaded.

### FR-5 Vehicle drawing
- AC: One drawing from above per body type (sedan, SUV, pickup, minivan, cargo van), in that body type's color. `ev_hybrid` has a color of its own.
- AC: Every spot is marked where it is and joined by a line to its name at the side of the drawing, front to rear. The names are the controls: links, at least 44 px, clear of each other and of the drawing at every width from 320 px. Pressing the mark itself does the same.
- AC: A spot with a warning line (FR-6) has its icon on its name: a bolt for high voltage and hot parts, a triangle for airbags and fuel. Its accessible name names those hazards. The chosen name is filled and has `aria-current`.
- AC: A spot's side comes only from the cited sources. When they do not state one, or it differs by year or version, its outline is dashed, and the line under the drawing says what that means.
- AC: The line under the drawing says "Not to scale." Seats and wheels are decoration.
- AC: The marks are grouped by the six zones, one group per zone.
- AC: A drawing has room for 20 spots (SCHEMA §10, X11).

### FR-6 Cards and hazard display
- AC: Card order on screen: **warning line** (when there is one) → short name → one line on how to open or find it (`brief`) → side, access, powertrain, years and trim, as short labels → "Steps and source", closed.
- AC: The warning line is one sentence with icon + text + color, only for `srs_airbag_wiring`, `ev_high_voltage`, `fuel_lines` and `hot_components`. It covers all of them that the void declares, the most severe first. The other hazards have no line on screen; the steps say to look before reaching in.
- AC: "Steps and source" has the summary, the inspection steps, the void's own safety note, the normal look and signs of tampering, and the verification level with every source: type, title, publisher, reference/section, URL (if any) and the date it was checked. It closes again when another spot is chosen.
- AC: Card order in print: **hazard banner** → title → location → verification and origin badges → access level and tools → summary → inspection steps → tamper indicators → sources. The banner lists every hazard by severity, each with icon + label + standard caution text. `none_noted` reads "No specific hazard documented. Use standard precautions." It never says "safe".

### FR-7 "Before you start" checklist
- AC: At the top of every printed vehicle and guide sheet, not on screen. Content: identify the powertrain (orange high-voltage cabling means EV or hybrid); treat SRS and high-voltage systems as live unless the OEM emergency response guide says otherwise; wear cut-resistant gloves; look before you reach. For a vehicle with a hybrid or electric powertrain it starts with "This vehicle has a high-voltage system: a silent vehicle may still be on."

### FR-8 No-profile honesty
- AC: Implements the "What the reader sees" table in §8 exactly. Never shows another generation's or another model's voids as if they applied.

### FR-9 About and data-integrity page
- AC: Opens short: what ClearSweep is and the disclaimer, then closed sections. Print opens them all.
- AC: Explains the two-layer model, verification levels, sourcing policy, content scope, disclaimer, licenses (MIT for code, CC BY-SA 4.0 for `/content`), and how to contribute through a GitHub pull request.
- AC: Shows the data version (content build date + commit) and counts: profiles, platforms, voids by verification level, and profiles due for re-review.

### FR-10 Theme
- AC: Dark mode by default, regardless of OS preference. Light-mode toggle in the header. The choice is stored in `localStorage` only. No flash of the wrong theme on load.
- AC: Body text contrast ≥ 7:1 in both themes; all text ≥ 4.5:1; form field borders ≥ 3:1.
- AC: Flat, opaque surfaces in both themes: asphalt with white lane paint in dark, concrete in light.

### FR-11 Print field sheet
- AC: Printing a profile or guide page gives a clean, black-on-white sheet: header (vehicle, generation, powertrains), "Before you start" checklist, grayscale drawing with every spot numbered and named, **every card in full** with its number and its hazards boxed at the top, source citations, disclaimer, and a footer with data version, print date and page URL ("Printed <YYYY-MM-DD> · <URL>", local date, filled in by the browser and refreshed just before printing).
- AC: A vehicle's sheet goes on with "General guidance": the cards of its body-type baseline and, for hybrids and EVs, the overlay, by zone. Then the profile's facts and identity sources.
- AC: Everything closed or left off on screen prints, whatever spot or powertrain is chosen.
- AC: No navigation, search, toggles or buttons in print.

### FR-12 Offline (installable PWA)
- AC: Web app manifest + hand-written service worker. After one online visit, every exported page, the search index, and static assets work offline.
- AC: The worker saves the whole export when it installs and never caches a page because it was opened, so the offline copy is identical on every device and records nothing about which vehicles were viewed. An update downloads only the files that changed; the others are copied from the build in use once their SHA-256 matches the new build's.
- AC: The footer shows "Data as of <date> (UTC)" from the build (the build date is in UTC, so it can differ by a day from the local "Printed" date). When a newer build is available, a non-blocking "Updated vehicle data is available." prompt with a "Reload" button stays at the bottom of the screen, wherever the page is scrolled. It is never printed.
- AC: After "Reload", the prompt says "Updating…" and the page is held still until it reloads: scrolling and pointing are off, keyboard focus still moves. This normally takes one to two seconds, also when "Reload" is pressed while scrolling. After 5 seconds the page can be used again, and the prompt says it is still loading.
- AC: After "Reload", no open page is left without its styles or scripts, or on the older data. A page caught halfway between the two builds is opened again.
- AC: An understated footer line (screen only, worked out in the browser, nothing stored) reports offline readiness and updates live: "Saving offline copy…" while the first worker installs, "Available offline." once a worker is active or controls the page, and "Offline — using saved copy." (or "Offline." with no worker) when the connection drops.
- AC: No background sync, push notifications, or other permissions.

### FR-13 Accessibility and input
- AC: Fully keyboard operable; visible focus rings; skip-to-content link; landmarks; reduced motion respected. No single-key shortcut works on the whole page (WCAG 2.1.4).
- AC: Every interactive target ≥ 44×44 px. Works with gloves on touchscreen laptops; no hover-only interactions.

## 10. Non-functional requirements

| Area | Requirement |
|---|---|
| Architecture | Next.js App Router static export (`output: "export"`, `images: { unoptimized: true }`, `trailingSlash: true`). Deployable to any static host; `basePath` configurable by env |
| Stack | TypeScript `strict: true`, Tailwind CSS, Zod, MiniSearch, Vitest; Playwright dev-only |
| Performance | Lighthouse mobile ≥ 95 for Performance, Accessibility and Best Practices. First-load JS ≤ ~150 KB gzipped per route, except vehicle profile pages at ≤ ~160 KB (measured: 158 to 159 KB): they load one more script, about 6.5 KB, with their body type's guide and the EV/Hybrid overlay for the printed sheet, instead of a copy in every page's HTML. The Next.js and React runtime alone is about 138 KB. First-load JS is the gzipped size of the scripts a page loads, without the `noModule` polyfill that modern browsers skip. Search data embedded in the home page; the search engine loads on first use |
| Accessibility | WCAG 2.2 AA minimum; AAA contrast for body text in dark mode |
| Privacy | Zero third-party requests, cookies, analytics or fingerprinting. Only the theme is stored, in `localStorage` |
| Security | CSP via `<meta>`, written into every exported page after the build: `default-src 'self'`, inline scripts allowed only by per-page SHA-256 hash, `object-src 'none'`, `frame-src 'none'`, `base-uri 'self'`, `form-action 'none'`. Hosts that can send headers should add `frame-ancestors 'none'`. No `dangerouslySetInnerHTML`; all content renders as text |
| Browsers | Chrome and Edge (last 2 versions), Safari and iOS Safari 16+, Firefox ESR |
| Reliability | The build fails on any invalid content, so invalid content can never reach the site |
| Localization | v1 is English only: US English terminology, for US and Canada market vehicles. Canadian French (`fr-CA`) is deferred to a milestone after v1. Imperial units, with metric alongside when the OEM source gives it |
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
- [ ] Every `brief` restates its card: no side, size or step the card does not have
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
| M2 Baselines | Six baseline files (from maintainer-supplied sources), five body drawings, cards, hazard display, guide pages, theme | FR-3, FR-5, FR-6, FR-7, FR-10 pass |
| M3 Discovery | Registry, search index, search UI, browsing by body type and make, no-profile flow, home page | FR-1, FR-2, FR-8 pass |
| M4 Profiles | Platform and vehicle pipeline, resolver, profile page, About page, first profiles from maintainer-supplied OEM sources | FR-4, FR-9 pass |
| M5 Field polish | Print field sheet, accessibility pass, Playwright E2E suite | FR-11, FR-13 pass; Lighthouse targets met |
| M6 Offline | Manifest, service worker, data-version stamp, update prompt | FR-12 passes, including the offline-reload E2E |
| v1.0 | Release | All FRs met; docs current |

## 14. Risks and mitigations

| Risk | Mitigation |
|---|---|
| Inaccurate vehicle facts | Verified-or-absent rule; Zod-enforced source and verification level; review checklist; visible citations |
| Content misused for concealment | Scope limited to factory anatomy and detection; no concealment, build or defeat content; out-of-scope PRs rejected |
| Injury during an inspection | A warning line first on every card that needs one (airbags, high voltage, fuel, hot parts), short enough to be read; every hazard in full and the "Before you start" checklist on the printed sheet; conservative copy; no invented wait times |
| Guidance applied beyond its sources | Disclaimer in app and print: verify against the cited OEM documentation and consult a qualified technician |
| Stale data, especially in offline caches | `lastReviewed`, data-version stamp, update prompt, 24-month re-review flag |
| Drawing read as exact | One drawing per body type, labeled "Not to scale"; an unknown side is dashed; the card says where the spot is |
| Accidental data collection | No forms or analytics; CSP blocks third-party origins; only the theme is stored; review checklist |

## 15. Open questions

1. ~~Hosting target (GitHub Pages, Cloudflare Pages, Netlify) and project domain.~~ **Resolved:** GitHub Pages, at https://beemer0.github.io/Clearsweep/. `.github/workflows/pages.yml` builds and deploys it on every push to `main`. No custom domain is set up.
2. ~~Who reviews `community_verified` entries, and do hazard changes need a second reviewer?~~ **Resolved:** while there is one maintainer, the maintainer reviews every content PR against the §11 checklist, checks that raw field notes are scrubbed (no PII), and checks every hazard edit directly against the cited OEM owner's manual or emergency response guide. Once there are more maintainers, hazard changes and `community_verified` entries need a second reviewer.
3. ~~Which sources will back the six baselines (M2), and which models come first in M4?~~ **Resolved:** M2 and M4 are complete. All six baselines and 120+ vehicle profiles backed by OEM documents are live.
