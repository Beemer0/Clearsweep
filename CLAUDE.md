# ClearSweep — Claude Code Guide

ClearSweep is a free, open-source, **read-only, 100% static** browser app: a field reference of vehicle OEM voids, factory hidden storage compartments, and safety-aware inspection guides for law enforcement officers. Coverage: US & Canada market vehicles.

- Product requirements: [docs/PRD.md](docs/PRD.md)
- Content data model and validation rules: [docs/SCHEMA.md](docs/SCHEMA.md)

If a request conflicts with this file, stop and ask. Never work around a non-negotiable.

## Non-negotiables

These hold even when a request casually asks for the opposite. Decline, and point to this section.

1. **Browser-only, 100% static.** Next.js App Router with `output: "export"`, `images: { unoptimized: true }`, `trailingSlash: true`. No backend server, database, API keys, server actions, middleware, ISR, or runtime route handlers (route handlers only with `dynamic = "force-static"`, emitted at build). No runtime requests to any third-party origin.
2. **Open and read-only.** No login, accounts, write/submission/contact forms, comments, analytics, telemetry, error-reporting SaaS, cookies, or tracking. No PII or CJI anywhere: code, content, tests, fixtures, logs. Search runs entirely on-device. The only persisted state is the theme choice in `localStorage`. Never persist search history, viewed vehicles, or anything else.
3. **No VIN lookup.** No VIN decoding APIs, barcode/QR scanning, or camera, microphone, geolocation, or any other device permission. Discovery = fuzzy search with aliases + cascading Make → Model → Year/Generation picker + Universal Body-Type Guides.
4. **No photos.** No raster vehicle images, no uploads. Visuals are reusable interactive SVG zone schematics and structured text cards only.
5. **Two-layer knowledge model.** Layer 1: six Universal Body-Type Baselines (`sedan`, `suv`, `pickup`, `minivan`, `cargo_van`, `ev_hybrid`). Layer 2: shared platforms (`content/platforms/`) + verified vehicle generation profiles (`content/vehicles/<make>/<model>/<years>-<gen>.json`) tracking `powertrains` (`ICE`, `Hybrid`, `EV`). When no profile exists, say so plainly and link the matching baseline. Never imply coverage that does not exist.
6. **Strict data integrity.** Every void requires `source` and `verificationLevel` (`oem_documented`, `general_anatomy`, `community_verified`). Follow the protocol below.
7. **Hazards first.** Every void declares `safetyHazards` (one or more of `none_noted`, `srs_airbag_wiring`, `ev_high_voltage`, `fuel_lines`, `sharp_sheet_metal`, `blind_reach_sharps`, `hot_components`). Every card renders its hazard banner before anything else.
8. **Six zones, 1:1 with SVG regions:** `engine_bay_firewall`, `dash_console`, `cabin_seats_floor`, `doors_pillars_rockers`, `cargo_trunk_quarters`, `undercarriage_bumpers`. Never add, rename, or merge zones without a schema migration.
9. **Content scope.** Factory voids, OEM storage, non-destructive inspection, and tamper indicators only. Never write content on building aftermarket compartments ("traps"), trap activation sequences, concealment techniques, defeating locks or security systems, or destructive entry.

## Data integrity protocol (for Claude)

- **Never author vehicle-specific facts from memory.** This covers compartments, voids, panel and fastener/Torx sizes, trim levels, generation codes and year ranges, platform sharing, powertrain availability, and HV/SRS component locations.
- Vehicle-specific content comes only from (a) public OEM documentation the user supplies or points to, or (b) notes the user provides. Every void needs `source` + `verificationLevel`; every profile needs `identitySources`.
- Never fabricate URLs, document numbers, page numbers, or section titles. If a citation is incomplete, ask. Do not fill gaps.
- Unsure whether a fact is verified? Do not add it. Note `TODO(content): …` in the PR description (never inside content JSON) and ask the user.
- `general_anatomy` is for Layer 1 baselines only and describes construction common to a body type, never a specific model.
- `fastenerNotes` only on `oem_documented` voids. Elsewhere use the generic `tools` enum, never sizes.
- Never invent safety wait times (SRS capacitor discharge, HV shutdown). Caution copy says: follow the OEM emergency response guide; if unknown, treat as live.
- Raw field notes are never committed. Commit only a scrubbed summary + opaque `noteId`. Strip names, agencies, case/incident numbers, locations, plates, VINs, and incident dates.
- Docs, tests, and fixtures use placeholders (`example-make`, `example-model`, `example-platform`, `https://example.com/...`), never real vehicles with made-up facts.

## Stack

Next.js (App Router, static export) · TypeScript `strict: true` · Tailwind CSS · Zod · MiniSearch · Vitest + React Testing Library · Playwright (dev-only E2E). Exact versions are pinned in `package.json`.

- TypeScript stays below 6.1 and ESLint on 9.x until `eslint-config-next` (via `typescript-eslint` and its React/import plugins) supports newer versions. Check peer ranges before bumping.
- MiniSearch, React Testing Library and Playwright are added in the milestone that first uses them (M3, M2, M5).

## Commands (planned)

| Script | Purpose |
|---|---|
| `npm run dev` | Local dev server |
| `npm run build` | Static export to `out/`; `prebuild` runs `validate:content`, `postbuild` fixes Windows segment files |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run lint` | ESLint |
| `npm run validate:content` | Zod + cross-file validation of everything under `content/` |
| `npm test` | Vitest (unit, component, content validation) |
| `npm run test:coverage` | Vitest with coverage (≥ 80% required) |
| `npm run test:e2e` | Playwright against a locally served `out/` (added in M5) |

## Layout

```
content/
  registry/makes.json            # makes → models (bodyType); no years
  aliases.json                   # search slang/abbreviations → make, model or baseline
  baselines/<baselineId>.json    # the 6 Layer-1 baselines (all required)
  platforms/<platformId>.json    # shared platform voids
  vehicles/<make>/<model>/<yearStart>-<yearEnd|present>-<gen>.json
src/
  app/                           # routes: /, /baselines/[bodyType]/, /vehicles/[make]/[model]/[gen]/ (docs/SCHEMA.md §9)
  app/globals.css                # theme tokens (dark default, light opt-in) + print field-sheet styles
  components/                    # Omnibox, VehiclePicker, VehicleDiagram, VoidCard, ZoneFilters, InspectionView, …
  schemas/                       # Zod schemas, one module per entity; catalog.ts re-exports all
  lib/content/                   # reading + validation (V/X rules); repository.ts is the server-only loader
  lib/catalog.ts                 # build-time catalog: merged voids per page + client search dataset (server-only)
  lib/resolve.ts                 # merge precedence vehicle → platform → baseline
  lib/search.ts, search-dataset.ts, normalize.ts   # client search (MiniSearch), dataset builder, compact()
  lib/filters.ts, diagram.ts     # card filters; schematic geometry
  lib/hazards.ts, labels.ts      # hazard severity/tone/caution copy; officer-facing labels
public/sw.js, manifest.webmanifest   # hand-written offline service worker + PWA manifest
scripts/                         # validate-content (prebuild), flatten-export-segments (postbuild)
tests/                           # schema, content validation, search/merge/filters/diagram suites
docs/                            # PRD.md, SCHEMA.md, migrations/
```

## Static-export rules

- Every dynamic route exports `generateStaticParams` and `export const dynamicParams = false`.
- Content loaders use `node:fs` with `import "server-only"` and run at build time only. Client components receive plain, already-validated props.
- Never use `next/headers`, `cookies()`, server actions, middleware, `revalidate`, or `next/image` optimization.
- Respect `NEXT_PUBLIC_BASE_PATH` in every hand-built URL, the service worker scope, and the search-index fetch.
- No external fonts, CDNs, or scripts. System font stack. CSP via `<meta>` with `default-src 'self'`; the inline theme script is allowed by hash.

## Coding conventions

- Strict TypeScript; no `any`; no non-null `!` on content data. Types come from Zod (`z.infer`), never hand-duplicated.
- Validate at every boundary: content at build time, the search-index JSON when the client loads it.
- Immutable data: never mutate loaded content; return new objects.
- Files 200–400 lines typical, 800 max. Functions < 50 lines. Nesting ≤ 4 levels; prefer early returns.
- No `console.log` in app code. Build and validation scripts fail loudly with file path + Zod issue path.
- Named constants for breakpoints, limits, and search thresholds.
- Copy enum values exactly from docs/SCHEMA.md §3. Never re-spell them.

## UI rules

- Dark mode by default (high contrast, night-shift friendly), light toggle, no flash of the wrong theme.
- Touch targets ≥ 44×44 px, including SVG zone regions, chips, and picker options. No hover-only interactions.
- Split pane (schematic + zone list | cards) at `lg` (≥ 1024 px) for MDT laptops; stacked on phones.
- Void card order: hazard banner → title / zone / verification badge → location → access level → inspection steps → tamper indicators → source. Hazards never move down.
- Never convey meaning by color alone: hazards and badges use icon + text + color.
- WCAG 2.2 AA minimum. Schematic regions are keyboard operable (`role="button"`, `tabIndex={0}`, `aria-pressed`, Enter/Space).
- Any new card field is also added to the print field-sheet stylesheet.
- Schematics are labeled "Schematic — not to scale". Profile pages show `lastReviewed` and the data version.

## Testing

- TDD: write the failing test first. Coverage ≥ 80% (lines, branches, functions, statements).
- The content validation suite (every rule in docs/SCHEMA.md §10) must pass before any merge.
- Unit: schema refinements, resolver, search normalization and aliases, hazard ordering.
- Component: hazard-first card order, schematic keyboard and selection, theme toggle, no-profile fallback.
- E2E (Playwright on static `out/`): search → profile, picker cascade, no-profile → baseline, print field sheet, offline reload.

## Git

- Conventional commits: `feat|fix|refactor|docs|test|chore|perf|ci: <description>`.
- Content PRs: one vehicle generation or platform per PR. The description lists every source and how it was checked. The reviewer completes the checklist in docs/PRD.md §11.

## Definition of done

- [ ] `typecheck`, `lint`, `validate:content`, `test:coverage` (≥ 80%), `build`, and (from M5) `test:e2e` pass
- [ ] No new runtime network origin, device permission, persisted state, or form
- [ ] Hazards render first; targets ≥ 44 px; verified in dark, light, print, phone, and MDT widths
- [ ] Every new void has `source`, `verificationLevel`, `safetyHazards`; no vehicle facts from memory
- [ ] docs/PRD.md and docs/SCHEMA.md updated if behavior or schema changed
