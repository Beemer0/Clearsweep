# ClearSweep — Claude Code Guide

ClearSweep is a free, open-source, **read-only, 100% static** browser app: a technical training reference of factory vehicle voids, OEM storage compartments, and safety-aware inspection guides. Coverage: US & Canada market vehicles.

- Product requirements: [docs/PRD.md](docs/PRD.md)
- Content data model and validation rules: [docs/SCHEMA.md](docs/SCHEMA.md)
- Researching and checking OEM citations: [docs/CONTENT-WORKFLOW.md](docs/CONTENT-WORKFLOW.md)

If a request conflicts with this file, stop and ask. Never work around a non-negotiable.

## Non-negotiables

These hold even when a request casually asks for the opposite. Decline, and point to this section.

1. **Browser-only, 100% static.** Next.js App Router with `output: "export"`, `images: { unoptimized: true }`, `trailingSlash: true`. No backend server, database, API keys, server actions, middleware, ISR, or runtime route handlers (route handlers only with `dynamic = "force-static"`, emitted at build). No runtime requests to any third-party origin.
2. **Open and read-only.** No login, accounts, write/submission/contact forms, comments, analytics, telemetry, error-reporting SaaS, cookies, or tracking. No personal data (PII) anywhere: code, content, tests, fixtures, logs. Search runs entirely on-device. The only persisted state is the theme choice in `localStorage`. Never persist search history, viewed vehicles, or anything else.
3. **No VIN lookup.** No VIN decoding APIs, barcode/QR scanning, or camera, microphone, geolocation, or any other device permission. Discovery = fuzzy search with aliases + cascading Make → Model → Year/Generation picker + Universal Body-Type Guides.
4. **No photos.** No raster vehicle images, no uploads. Visuals are reusable interactive SVG zone schematics and structured text cards only.
5. **Two-layer knowledge model.** Layer 1: six Universal Body-Type Baselines (`sedan`, `suv`, `pickup`, `minivan`, `cargo_van`, `ev_hybrid`). Layer 2: shared platforms (`content/platforms/`) + verified vehicle generation profiles (`content/vehicles/<make>/<model>/<years>-<gen>.json`) tracking `powertrains` (`ICE`, `Hybrid`, `EV`). When no profile exists, say so plainly and link the matching baseline. Never imply coverage that does not exist.
6. **Strict data integrity.** Every void requires `source` and `verificationLevel` (`oem_documented`, `general_anatomy`, `community_verified`). Follow the protocol below.
7. **Hazards first.** Every void declares `safetyHazards` (one or more of `none_noted`, `srs_airbag_wiring`, `ev_high_voltage`, `fuel_lines`, `sharp_sheet_metal`, `blind_reach_sharps`, `hot_components`). Every card renders its hazard banner before anything else. Enclosed or recessed reach-in spaces (glove boxes, bins, wells) get `blind_reach_sharps`; `none_noted` is only for open, unobstructed areas.
8. **Six zones, 1:1 with SVG regions:** `engine_bay_firewall`, `dash_console`, `cabin_seats_floor`, `doors_pillars_rockers`, `cargo_trunk_quarters`, `undercarriage_bumpers`. Never add, rename, or merge zones without a schema migration.
9. **Content scope.** Factory voids, OEM storage, non-destructive inspection, and tamper indicators only. Never write content on building aftermarket compartments ("traps"), trap activation sequences, concealment techniques, defeating locks or security systems, or destructive entry.

## Data integrity protocol (for Claude)

- **Never author vehicle-specific facts from memory.** This covers compartments, voids, panel and fastener/Torx sizes, trim levels, generation codes and year ranges, platform sharing, powertrain availability, and HV/SRS component locations.
- Vehicle-specific content comes only from (a) public OEM documentation the user supplies or points to, or (b) notes the user provides. Every void needs `source` + `verificationLevel`; every profile needs `identitySources`.
- Never fabricate URLs, document numbers, page numbers, or section titles. If a citation is incomplete, ask. Do not fill gaps.
- Check every OEM quote against its page with `check:quotes` before writing it into a card (docs/CONTENT-WORKFLOW.md). Downloads and quotes files stay in the git-ignored `.sources/` and are never committed.
- Unsure whether a fact is verified? Do not add it. Note `TODO(content): …` in the PR description (never inside content JSON) and ask the user.
- `general_anatomy` is for Layer 1 baselines only and describes construction common to a body type, never a specific model.
- `fastenerNotes` only on `oem_documented` voids. Elsewhere use the generic `tools` enum, never sizes.
- Never invent safety wait times (SRS capacitor discharge, HV shutdown). Caution copy says: follow the OEM emergency response guide; if unknown, treat as live.
- Raw field notes are never committed. Commit only a scrubbed summary + opaque `noteId`. Strip names, emails, phone numbers, locations, plates, VINs, and dates.
- Docs, tests, and fixtures use placeholders (`example-make`, `example-model`, `example-platform`, `https://example.com/...`), never real vehicles with made-up facts.

## Stack

Next.js (App Router, static export) · TypeScript `strict: true` · Tailwind CSS · Zod · MiniSearch · Vitest + React Testing Library · Playwright (dev-only E2E). Exact versions are pinned in `package.json`.

- TypeScript stays below 6.1 and ESLint on 9.x until `eslint-config-next` (via `typescript-eslint` and its React/import plugins) supports newer versions. Check peer ranges before bumping.
- Component tests use React Testing Library on jsdom (`// @vitest-environment jsdom` per `*.test.tsx` file, setup in `tests/support/dom.ts`). E2E runs every spec in Chromium (desktop, Pixel 7), Firefox (desktop) and WebKit (desktop Safari, iPhone 15), the docs/PRD.md §10 browsers (`npx playwright install chromium firefox webkit` once; `--project=<name>` runs one). CI runs one job per engine. Skip a test for one engine only where Playwright cannot emulate the behavior there, with the reason in the skip.

## Commands

| Script | Purpose |
|---|---|
| `npm run dev` | Local dev server |
| `npm run build` | Static export to `out/`; `prebuild` runs `validate:content`, `postbuild` fixes Windows segment files, writes each page's CSP, then writes the offline precache list into `sw.js` |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run lint` | ESLint |
| `npm run validate:content` | Zod + cross-file validation of everything under `content/` |
| `npm test` | Vitest (unit, component, content validation) |
| `npm run test:coverage` | Vitest with coverage (≥ 80% required) |
| `npm run check:csp` | Checks every page in `out/` has a complete CSP; run before any deploy |
| `npm run check:offline` | Checks `out/sw.js` precaches exactly the exported files; run before any deploy |
| `npm run fetch:source -- <url> [name]` | Dev-only: downloads an OEM document into the git-ignored `.sources/` with a provenance sidecar |
| `npm run check:quotes -- <quotes.json>` | Dev-only: checks each research quote against its PDF page or HTML text (`--page <txt> <n>` prints a page) |
| `npm run check:sources` | Checks every source URL cited in `content/` still serves its document (dev and CI only, needs network). Fails on BROKEN or STUB; REDIRECTED and BLOCKED need a manual check. Runs weekly in `.github/workflows/sources.yml`, never on push or PR. Never edits content: replacement URLs come from the maintainer |
| `npm run test:e2e` | Playwright (Chromium, Firefox, WebKit; laptop and phone) against `out/` served by `scripts/serve-export.ts`; run after `build` |

## Layout

```
content/
  registry/makes.json            # makes → models (bodyType); no years
  aliases.json                   # search slang/abbreviations → make, model or baseline
  baselines/<baselineId>.json    # the 6 Layer-1 baselines (all required)
  platforms/<platformId>.json    # shared platform voids
  vehicles/<make>/<model>/<yearStart>-<yearEnd|present>-<gen>.json
src/
  app/                           # routes: /, /about/, /baselines/[bodyType]/, /vehicles/[make]/[model]/[gen]/ (docs/SCHEMA.md §9)
  app/globals.css                # theme tokens (dark default, light opt-in) + print field-sheet styles
  components/                    # Omnibox, VehiclePicker, ProfileDirectory, VehicleDiagram, VoidCard, ZoneFilters, InspectionView (guide pages), …
                                 # vehicle pages: VehicleInspection (loads the guide), PinnedInspectionView, PinnedSchematic, AreaRow; shared with guide pages: SchematicLayers, CardParts, useInspection
  schemas/                       # Zod schemas, one module per entity; catalog.ts re-exports all. enums.ts and limits.ts hold no Zod (client-safe); enum-schemas.ts builds the Zod enums
  lib/content/                   # reading + validation (V/X rules); repository.ts is the server-only loader
  lib/catalog.ts                 # build-time catalog: merged voids per page + client search dataset (server-only)
  lib/resolve.ts                 # merge precedence vehicle → platform → baseline
  lib/baseline-voids.ts, guides/ # one client script per body type (its baseline + ev_hybrid); only vehicle pages load theirs
  lib/search.ts, search-dataset.ts, normalize.ts   # client search (MiniSearch), dataset builder, compact()
  lib/filters.ts, diagram.ts, pins.ts   # card filters; schematic geometry; numbered pins
  lib/hazards.ts, labels.ts      # hazard severity/tone/caution copy; user-facing labels
  lib/take-update.ts             # "Reload" on the update prompt: hold the page still, wait for a quiet worker, then switch
  lib/coverage.ts                # About page counts: profiles, voids by level, due for re-review
  lib/build/                     # postbuild steps: flatten-segments, csp, precache
  lib/research/                  # dev-only citation tooling for scripts/ (download, quote checks); never imported by the app
  lib/sources/                   # check:sources only (never imported by the app): collect cited URLs, classify, fetch with an injected fetch, report
  lib/page-metadata.ts, sitemap.ts   # page descriptions + Open Graph; static sitemap (NEXT_PUBLIC_SITE_URL)
public/sw.js, manifest.webmanifest   # hand-written service worker (precaches the whole export, never caches on view) + PWA manifest
public/.nojekyll                 # keeps GitHub Pages from dropping _next/
public/_headers, robots.txt      # edge security headers (Cloudflare Pages, Netlify); crawler rules. Never precached
public/icon-*.png, apple-touch-icon.png   # rendered from icon.svg by scripts/render-icons.ts (one-off)
scripts/                         # validate-content (prebuild); flatten-export-segments, inject-csp, write-precache (postbuild); serve-export + export-server (E2E);
                                 # fetch-source, check-quotes (dev-only research); check-sources (weekly)
tests/                           # schema, content, search/merge/filters/diagram, build (CSP, precache, sw.js), research, sources (link check, no network) suites;
                                 # components/ (RTL, *.test.tsx); e2e/ (Playwright, *.spec.ts)
docs/                            # PRD.md, SCHEMA.md, CONTENT-WORKFLOW.md, migrations/
.sources/                        # git-ignored research downloads and quotes files (untrusted, never committed)
```

## Static-export rules

- Every dynamic route exports `generateStaticParams` and `export const dynamicParams = false`.
- Content loaders use `node:fs` with `import "server-only"` and run at build time only. Client components receive plain, already-validated props.
- Never use `next/headers`, `cookies()`, server actions, middleware, `revalidate`, or `next/image` optimization.
- Respect `NEXT_PUBLIC_BASE_PATH` in every hand-built URL, the service worker scope, and the search-index fetch.
- No external fonts, CDNs, or scripts. System font stack. CSP via `<meta>` with `default-src 'self'`, written into every exported page by `postbuild` (`src/lib/build/csp.ts`). Inline scripts (the theme script and Next's per-page RSC payload) are allowed only by SHA-256 hash, and any other inline script fails the build. No `'unsafe-inline'`, no inline `style` attributes or `<style>` tags. Deploy only the output of `npm run build`.
- First-load JS budget (docs/PRD.md §10): client components never import Zod (about 30 KB gzipped, and its object schemas trip the CSP) or MiniSearch statically. Take enum values and types from `@/schemas/enums` and limits from `@/schemas/limits`; the Omnibox loads `@/lib/search` with `import()` on first use. `tests/build/client-imports.test.ts` enforces this.

## Coding conventions

- Strict TypeScript; no `any`; no non-null `!` on content data. Types come from Zod (`z.infer`), never hand-duplicated. The one exception is the enum types in `src/schemas/enums.ts`, which derive from their `as const` arrays so client code can use them without Zod; `tests/schema/enums.test.ts` checks each equals its `z.infer` type.
- Validate at every boundary: content at build time, the search-index JSON when the client loads it.
- Immutable data: never mutate loaded content; return new objects.
- Files 200–400 lines typical, 800 max. Functions < 50 lines. Nesting ≤ 4 levels; prefer early returns.
- No `console.log` in app code. Build and validation scripts fail loudly with file path + Zod issue path.
- Named constants for breakpoints, limits, and search thresholds.
- Copy enum values exactly from docs/SCHEMA.md §3. Never re-spell them.

## UI rules

- Dark mode by default (high contrast, night-shift friendly), light toggle, no flash of the wrong theme.
- Glass surfaces over a blueprint backdrop. The backdrop is decoration on `body::before` / `::after`; the page background lives on `<html>`. Use `glass` for containers, `glass-strong` for text-bearing surfaces, and `glass-card` (no `backdrop-filter`) for anything that repeats per card — a profile renders one card per inspection area, and a compositing layer each would cost the Lighthouse budget.
- **Hazard surfaces are never translucent.** Hazard banners, warn and danger fills and the "Before you start" panel stay at alpha 1 in both themes (`tests/e2e/glass.spec.ts`).
- Form controls keep `border-line`, not the fainter `border-glass-line`: WCAG 1.4.11 wants a visible boundary on an input, and the app is used with gloves.
- Translucency has three ways out, all by making the tokens opaque: `@supports not (backdrop-filter…)`, `prefers-reduced-transparency`, and print.
- Touch targets ≥ 44×44 px, including SVG zone regions, chips, and picker options. No hover-only interactions.
- Split pane (schematic + zone list | cards) at `lg` (≥ 1024 px) for laptops; stacked on phones.
- Void card order: hazard banner → title / zone / verification badge → location → access level → inspection steps → tamper indicators → source. Hazards never move down.
- Vehicle pages: a numbered pin (rule X11) and one closed row per model-specific void, naming all its hazards; opening it shows the hazard banner first. A pin's side comes only from the cited source, else `not_stated` (dashed). Whatever is closed on screen prints open (`print-open`).
- Never convey meaning by color alone: hazards and badges use icon + text + color.
- WCAG 2.2 AA minimum. Schematic regions are keyboard operable (`role="button"`, `tabIndex={0}`, `aria-pressed`, Enter/Space).
- Any new card field is also added to the print field-sheet stylesheet.
- Schematics are labeled "Schematic — not to scale". Profile pages show `lastReviewed` and the data version.

## Testing

- TDD: write the failing test first. Coverage ≥ 80% (lines, branches, functions, statements).
- The content validation suite (every rule in docs/SCHEMA.md §10) must pass before any merge.
- Unit: schema refinements, resolver, search normalization and aliases, hazard ordering.
- Component: hazard-first card order, schematic keyboard and selection, theme toggle, no-profile fallback.
- E2E (Playwright on static `out/`): search → profile, picker cascade, no-profile → baseline, print field sheet, offline reload, updating to a newer build (`tests/e2e/update.spec.ts`), and the accessibility audit (`tests/e2e/accessibility.spec.ts`: axe WCAG 2.2 A/AA in dark and light, landmarks, keyboard-only schematic, 44 px targets, reduced motion).

## Git

- Conventional commits: `feat|fix|refactor|docs|test|chore|perf|ci: <description>`.
- Content PRs: one vehicle generation or platform per PR. The description lists every source and how it was checked. The reviewer completes the checklist in docs/PRD.md §11.

## Definition of done

- [ ] `typecheck`, `lint`, `validate:content`, `test:coverage` (≥ 80%), `build`, and `test:e2e` pass
- [ ] No new runtime network origin, device permission, persisted state, or form
- [ ] Hazards render first; targets ≥ 44 px; verified in dark, light, print, phone, and laptop widths
- [ ] Every new void has `source`, `verificationLevel`, `safetyHazards` (and a `pin` on platforms and vehicles); no vehicle facts from memory
- [ ] docs/PRD.md and docs/SCHEMA.md updated if behavior or schema changed
