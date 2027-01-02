# ClearSweep — Content Schema

| | |
|---|---|
| Status | v0.3 |
| Schema version | 3 |
| Related | [PRD.md](PRD.md) · [CLAUDE.md](../CLAUDE.md) |

This document defines every content file, enum, validation rule and resolution rule. The Zod schemas in `src/schemas/` implement it exactly (one module per entity, all re-exported from `src/schemas/catalog.ts`), and TypeScript types are inferred from them (`z.infer`). If code and this document disagree, fix one of them in the same PR.

The code blocks are sketches of shape and intent; match the exact Zod API to the installed version.

## 1. Principles

1. **Content is JSON** under `content/`, committed to git, licensed CC BY-SA 4.0.
2. **Validated at build.** `validate:content` and `build` parse every file with Zod and run the cross-file checks in §10. Any failure stops the build and reports the file path and issue path. Invalid content can never reach the site.
3. **Verified or absent.** Vehicle-specific facts need a source and a verification level. Missing facts stay missing.
4. **Hazards are mandatory.** Every void declares at least one `safetyHazards` value.
5. **Stable ids.** Content ids are lowercase kebab-case slugs. Enum values are snake_case (or the exact casing in §3). Published ids never change without a migration note.
6. **Versioned.** Every top-level file has `"schemaVersion": 3`.
7. **Placeholders in examples.** Examples use `example-make`, `example-model`, `example-platform` and `https://example.com/...`. They show shape, not content.

## 2. Directory layout and file naming

```
content/
├── registry/
│   └── makes.json                          # makes → models (bodyType); no years
├── aliases.json                            # search slang/abbreviations → make, model or baseline
├── baselines/
│   ├── sedan.json
│   ├── suv.json
│   ├── pickup.json
│   ├── minivan.json
│   ├── cargo_van.json
│   └── ev_hybrid.json
├── platforms/
│   └── <platformId>.json                    # e.g. example-platform.json
└── vehicles/
    └── <makeId>/<modelId>/<yearStart>-<yearEnd|present>-<genSlug>.json
                                            # e.g. example-make/example-model/2019-2024-gen3.json
```

- **Baselines:** file name = `BaselineId` exactly (e.g. `cargo_van.json`). Exactly these six files.
- **Platforms:** file name = `<platformId>.json`, kebab-case.
- **Vehicles:** the basename (without `.json`) matches `^(\d{4})-(\d{4}|present)-([a-z0-9]+(?:-[a-z0-9]+)*)$`. Years are **model years**. `present` means a current generation and maps to `generation.yearEnd: null`.
- The `<makeId>/<modelId>` directories equal the profile's `make` and `model` fields, and both exist in the registry.
- A vehicle profile's `id` is its path under `content/vehicles/` without the extension: `example-make/example-model/2019-2024-gen3`.

## 3. Enums

Values are exact and case-sensitive. User-facing labels live in code (`src/lib/labels.ts`, `src/lib/hazards.ts`), not in content, except the per-baseline zone label override in §4.5.

```ts
// src/schemas/enums.ts
export const ZONE_IDS = [
  "engine_bay_firewall",
  "dash_console",
  "cabin_seats_floor",
  "doors_pillars_rockers",
  "cargo_trunk_quarters",
  "undercarriage_bumpers",
] as const; // also the render order
export const ZoneId = z.enum(ZONE_IDS);

export const SafetyHazard = z.enum([
  "none_noted",
  "srs_airbag_wiring",
  "ev_high_voltage",
  "fuel_lines",
  "sharp_sheet_metal",
  "blind_reach_sharps",
  "hot_components",
]);

export const VerificationLevel = z.enum(["oem_documented", "general_anatomy", "community_verified"]);
export const Powertrain = z.enum(["ICE", "Hybrid", "EV"]);
export const BaselineId = z.enum(["sedan", "suv", "pickup", "minivan", "cargo_van", "ev_hybrid"]);
export const BodyType = z.enum(["sedan", "suv", "pickup", "minivan", "cargo_van"]);
export const AccessLevel = z.enum(["visual_only", "no_tools", "trim_removal", "specialist"]);
export const VoidCategory = z.enum(["oem_storage", "oem_cavity", "common_inspection_area"]);
export const GenericTool = z.enum([
  "flashlight", "inspection_mirror", "borescope", "trim_panel_tool",
  "cut_resistant_gloves", "screwdriver_set", "socket_set", "torx_set", "creeper_or_mat",
]);
export const SourceType = z.enum([
  "oem_owners_manual", "oem_service_manual", "oem_body_repair_manual",
  "oem_emergency_response_guide", "oem_press_material", "general_reference", "field_note",
]);
export const PinArea = z.enum([
  "engine_bay",
  "instrument_panel", "front_console",
  "overhead", "front_footwell", "front_seats", "behind_front_seats", "rear_seat",
  "front_doors", "rear_doors", "pillars", "rockers",
  "cargo_area", "cargo_front", "tailgate",
  "under_front", "under_cabin", "under_rear", "bumpers",
]);
export const PinSide = z.enum(["driver", "center", "passenger", "both", "not_stated"]);
```

### 3.1 `ZoneId`: six zones, 1:1 with groups in the SVG drawing

| Value | Default label | Covers |
|---|---|---|
| `engine_bay_firewall` | Engine bay & firewall | Under-hood area, firewall, cowl; frunk on EVs |
| `dash_console` | Dash & console | Instrument panel, glovebox, center console, under-dash |
| `cabin_seats_floor` | Cabin, seats & floor | Seats and seat bases, floor pans, headliner, rear package shelf |
| `doors_pillars_rockers` | Doors, pillars & rockers | Door cavities, A/B/C/D pillars, rocker panels |
| `cargo_trunk_quarters` | Cargo, trunk & quarters | Trunk or cargo floor, spare-tire well, quarter panels, pickup bed |
| `undercarriage_bumpers` | Undercarriage & bumpers | Underbody, frame rails, fuel-tank area, bumper covers |

### 3.2 `SafetyHazard`

| Value | Severity (1 = highest) | Default label |
|---|---|---|
| `ev_high_voltage` | 1 | High voltage |
| `srs_airbag_wiring` | 2 | Airbag / SRS |
| `fuel_lines` | 3 | Fuel lines / tank |
| `hot_components` | 4 | Hot components |
| `blind_reach_sharps` | 5 | Blind reach: possible sharps |
| `sharp_sheet_metal` | 6 | Sharp sheet metal |
| `none_noted` | 7 | No hazard documented |

`none_noted` must be the only value when present. Enclosed or recessed reach-in spaces (glove boxes, bins, wells) get `blind_reach_sharps`; `none_noted` is only for open, unobstructed areas.

### 3.3 `VerificationLevel`

| Value | Meaning | Allowed in |
|---|---|---|
| `oem_documented` | Stated in public OEM documentation | platforms, vehicles |
| `community_verified` | Field-confirmed, maintainer-reviewed, from a scrubbed note | platforms, vehicles |
| `general_anatomy` | Construction common to a body type | **baselines only** |

### 3.4 `Powertrain`
`ICE` | `Hybrid` | `EV`. Plug-in hybrids are `Hybrid`.

### 3.5 `BaselineId`
`sedan` | `suv` | `pickup` | `minivan` | `cargo_van` | `ev_hybrid`.

### 3.6 `BodyType` (the drawings)
`sedan` | `suv` | `pickup` | `minivan` | `cargo_van`: the `BaselineId` values without `ev_hybrid`. Every registry model and every profile has exactly one. Map to the closest silhouette: coupes and hatchbacks → `sedan`; wagons and crossovers → `suv`; minivans and MPVs → `minivan`; cargo, passenger and cutaway vans → `cargo_van`; pickups, including "utility" trucks → `pickup`. Take the category from the OEM's own lineup page; when it disagrees with the model's own page (a pickup listed under SUVs), follow the model's page, and leave out a model whose OEM wording fits no silhouette.

### 3.7 `AccessLevel`

| Value | Meaning | Sort order |
|---|---|---|
| `visual_only` | Look only: light, mirror or borescope through existing openings | 1 |
| `no_tools` | Opens by hand through OEM-intended means (lids, covers, seat releases) | 2 |
| `trim_removal` | Needs trim panels or fasteners removed with hand tools | 3 |
| `specialist` | Needs a lift, technician or workshop | 4 |

### 3.8 `GenericTool`
Generic tools only, never sizes. Sizes belong in `fastenerNotes`, which only `oem_documented` voids may have.

### 3.9 `SourceType`

| Value | Use for | Allowed with |
|---|---|---|
| `oem_owners_manual` | Owner's manual, quick reference guide | `oem_documented`, `general_anatomy`, profile identity |
| `oem_service_manual` | Service or workshop manual | same |
| `oem_body_repair_manual` | Body-repair or collision manual | same |
| `oem_emergency_response_guide` | OEM emergency response / first-responder guide | same |
| `oem_press_material` | Official press release, media kit or spec sheet | same |
| `general_reference` | Published general reference on vehicle construction or safety | `general_anatomy` |
| `field_note` | Maintainer's scrubbed field note | `community_verified` |

### 3.10 `PinArea` and `PinSide`

Where the drawing marks a spot (§6). Each area belongs to one zone, and a void's pin must use an area of its own zone (V13).

| `PinArea` | Zone |
|---|---|
| `engine_bay` | `engine_bay_firewall` |
| `instrument_panel`, `front_console` | `dash_console` |
| `overhead`, `front_footwell`, `front_seats`, `behind_front_seats`, `rear_seat` | `cabin_seats_floor` |
| `front_doors`, `rear_doors`, `pillars`, `rockers` | `doors_pillars_rockers` |
| `cargo_area`, `cargo_front` (its front end, behind the seats), `tailgate` | `cargo_trunk_quarters` |
| `under_front`, `under_cabin`, `under_rear`, `bumpers` (front and rear) | `undercarriage_bumpers` |

`PinSide` is `driver`, `center`, `passenger`, `both` or `not_stated`. Use a side only when the void's cited sources state it; `both` when they name both sides. Otherwise, or when it differs by model year or version, use `not_stated`, which the drawing of a vehicle shows with a dashed outline. In a baseline, `side` says where the part typically is, and nothing is dashed. A door, pillar or rocker has no `center`, and the front console has only `center` or `not_stated`. Never infer one from what is usual, or from a drawing nobody checked.

## 4. Entities

### 4.1 Primitives

```ts
// src/schemas/primitives.ts
export const Slug = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
export const IsoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/); // refined to a real calendar date
// URLs are plain strings at this level; V5 requires https:// with a hostname.
export const ModelYear = z.number().int().min(1980).max(2100);
export const ShortText = z.string().trim().min(1).max(120);
export const ReferenceText = z.string().trim().min(1).max(240); // a citation's sections and pages
export const Brief = z.string().trim().min(1).max(90);    // one line on a phone card
export const BodyText = z.string().trim().min(1).max(600);
export const NoteId = z.string().regex(/^FN-[0-9A-Z]{6}$/); // opaque; encodes nothing
```

### 4.2 `Source`

```ts
export const Source = z.object({
  type: SourceType,
  title: ShortText,                 // document title
  publisher: ShortText.optional(),  // e.g. "Example Motor Co."
  reference: ReferenceText.optional(), // document number, section, page: "Storage, p. 312"
  url: z.string().max(2048).optional(), // https:// only (V5)
  noteId: NoteId.optional(),        // field_note only
  accessedDate: IsoDate,            // when the source was last checked
}).strict();
```

- `oem_*` and `general_reference` need `url` or `reference`, and must not have `noteId`.
- `field_note` needs `noteId` and must not have `url`.
- A void cites each document once: one citation per URL across `source` and `additionalSources`, with every page it relies on in `reference` (V12), which holds up to 240 characters.

### 4.3 `Void`

```ts
export const Void = z.object({
  id: Slug,                                           // the card's #anchor; unique per page (X5)
  title: ShortText,
  zone: ZoneId,
  category: VoidCategory,                             // oem_storage | oem_cavity | common_inspection_area
  locationPath: z.array(ShortText).min(1).max(5),     // ["Cargo area", "Floor", "Storage bin"]
  pin: z.object({                                     // where the drawing marks it
    area: PinArea,
    otherArea: PinArea.optional(),                    // a second place the card covers, e.g. both rows of doors
    side: PinSide,                                    // "not_stated" unless the cited sources say
    label: z.string().min(1).max(28),                 // short name on the drawing; `title` says it in full
  }).strict(),
  brief: Brief,                                       // how it opens, or where to look if it is look-only
  summary: BodyText,                                  // where it is, in plain words
  safetyHazards: z.array(SafetyHazard),               // ≥ 1, checked by V3
  safetyNote: BodyText.optional(),                    // void-specific caution, covered by a cited source
  accessLevel: AccessLevel,
  inspectionSteps: z.array(BodyText).min(1).max(8),   // non-destructive, imperative
  normalIndicators: z.array(ShortText).max(8).optional(),   // what factory-normal looks like
  anomalyIndicators: z.array(ShortText).max(8).optional(),  // what may indicate tampering
  tools: z.array(GenericTool).max(6).optional(),
  fastenerNotes: BodyText.optional(),                 // oem_documented only
  appliesTo: z.object({
    powertrains: z.array(Powertrain).min(1).optional(),
    years: z.object({ start: ModelYear, end: ModelYear }).strict().optional(),
    trimNote: ShortText.optional(),                   // "If equipped", or the trims the source names
  }).strict().optional(),                             // omitted = whole generation, all powertrains
  verificationLevel: VerificationLevel,
  source: Source,                                     // primary citation
  additionalSources: z.array(Source).max(7).optional(), // e.g. for a hazard the primary does not cover
  lastVerified: IsoDate,
}).strict();
```

Card display order is fixed (PRD FR-6). On screen: warning line (§6) → `pin.label` → `brief` → side, access and applies-to as short labels → closed: `summary`, `inspectionSteps`, `safetyNote`, normal vs anomaly indicators, verification level and sources. In print: hazard banner (with `safetyNote`) → `title`, `locationPath`, origin / category / verification badges → access, tools, applies-to → `summary` → `inspectionSteps` → indicators → sources. Every statement on a card must be supported by `source` or one of `additionalSources`.

**`brief`** is written from the same card and adds nothing to it: no side, size or step that the card does not have. It says how to open the spot ("Pull the handle. Locked? Use the key inside the fob."), or for a look-only spot what to look for and where. An open recall that changes how the vehicle must be handled goes here too. Plain sentences, ending in a period. It never says "safe", and never asks to open or touch a `visual_only` or `specialist` spot with high voltage. `tests/content/real-content.test.ts` checks these on every committed void.

### 4.4 `ZoneInfo`

```ts
export const ZoneInfo = z.object({
  label: ShortText,     // display label for this body type, e.g. pickup → "Bed & quarters"
  overview: BodyText,   // what this zone generally contains for this body type
}).strict();
```

### 4.5 `Baseline`

```ts
export const Baseline = z.object({
  schemaVersion: z.literal(3),
  id: BaselineId,
  name: ShortText,                                // "Pickup"
  description: BodyText,
  silhouette: BodyType,                           // body baselines: equals id
  overlay: z.literal("high_voltage").optional(),  // ev_hybrid only
  zones: z.record(ZoneId, ZoneInfo),              // all 6 keys required (V8)
  voids: z.array(Void).min(6),
  lastReviewed: IsoDate,
}).strict();
```

Baseline voids are all `general_anatomy`, and each still cites a real `source` (`general_reference` or an `oem_*` document that shows the general feature).

### 4.6 `Platform`

```ts
export const Platform = z.object({
  schemaVersion: z.literal(3),
  id: Slug,
  name: ShortText,                       // display name
  description: BodyText,
  bodyTypes: z.array(BodyType).min(1),   // body types built on it
  voids: z.array(Void).min(1),
  lastReviewed: IsoDate,
}).strict();
```

A platform never lists its member vehicles. Membership is claimed by each profile (`platformId`) and must be backed by that profile's `identitySources`.

### 4.7 `VehicleProfile`

```ts
export const VehicleProfile = z.object({
  schemaVersion: z.literal(3),
  id: z.string(),                          // "<make>/<model>/<basename>"
  make: Slug,                              // registry make id
  model: Slug,                             // registry model id
  generation: z.object({
    label: ShortText,                      // e.g. "3rd generation"
    code: ShortText.optional(),            // OEM or industry code
    yearStart: ModelYear,
    yearEnd: ModelYear.nullable(),         // null = current ("present")
  }).strict(),
  bodyType: BodyType,                      // may differ from the registry default
  powertrains: z.array(Powertrain).min(1),
  platformId: Slug.optional(),
  excludedPlatformVoids: z.array(Slug).optional(), // platform void ids that do not apply here
  identitySources: z.array(Source).min(1), // back generation, years, code, powertrains, platform
  voids: z.array(Void),                    // may be empty only if the platform supplies voids
  lastReviewed: IsoDate,
}).strict();
```

### 4.8 `Registry`

```ts
export const RegistryModel = z.object({
  id: Slug,                                 // "example-model"
  name: ShortText,                          // "Example Model"
  bodyType: BodyType,                       // default silhouette for the no-profile fallback
}).strict();

export const RegistryMake = z.object({
  id: Slug,
  name: ShortText,
  models: z.array(RegistryModel),           // may be empty: "no models listed yet"
}).strict();

export const Registry = z.object({
  schemaVersion: z.literal(3),
  makes: z.array(RegistryMake).min(1),
}).strict();
```

The registry holds names and default body types only: no years, generations, powertrains, trims or aliases. Entries are US/Canada-market models (current or discontinued) confirmed on public OEM sites. One entry per OEM model line: versions sold under the same model name (Hybrid, Plug-in Hybrid, Cargo / Passenger, sedan / hatchback) share it. A make may list no models yet; search then shows it with "no models listed yet".

### 4.9 `AliasTable` (`content/aliases.json`)

```ts
export const AliasEntry = z.object({
  alias: ShortText,                    // what people type: "chevy", "subie", "ram 1500", "truck"
  make: Slug.optional(),               // target: a make,
  model: Slug.optional(),              //   a make + model,
  baseline: BaselineId.optional(),     //   or a body-type baseline (exactly one; V11)
}).strict();

export const AliasTable = z.object({
  schemaVersion: z.literal(3),
  aliases: z.array(AliasEntry).min(1),
}).strict();
```

The single source of search aliases. Optional: without it, search still matches names through `compact()` (§8.2).

## 5. Resolution rules (vehicle page)

Implemented in `src/lib/resolve.ts`; the build-time catalog (`src/lib/catalog.ts`) applies it to every profile.

```
resolve(profile):
  vehicle   = profile.voids                                   → origin "vehicle"  (Model-Specific)
  platform  = platform.voids − excludedPlatformVoids          → origin "platform" (Shared Platform)
  baseline  = baselines[profile.bodyType].voids
            + baselines.ev_hybrid.voids if powertrains ∩ {Hybrid, EV} ≠ ∅
              − baseline voids whose appliesTo.powertrains ∩ powertrains = ∅
                                                              → origin "baseline" (Body-Type Baseline)
  result    = vehicle, then platform, then baseline           (merge precedence)
  per zone (ZONE_IDS order): sort by origin precedence, then AccessLevel order, then title
```

- The drawing and the cards on screen use the vehicle and platform voids only. The baseline voids are the "General guidance" part of the printed sheet; on screen the page links to the guides.
- Baseline voids that need a combustion engine (engine compartment and firewall, underbody fuel system, exhaust) carry `appliesTo.powertrains: ["ICE", "Hybrid"]`, so an EV-only profile does not inherit them. Every `ev_hybrid` overlay void is scoped too: the high-voltage cards carry `["Hybrid", "EV"]` and the front trunk card `["EV"]`, so a Hybrid profile without an EV powertrain gets no front trunk card. The baseline guide pages show every baseline void.
- Choosing a powertrain on a vehicle page takes the spots whose `appliesTo.powertrains` leave it out off the screen. Print always includes every card.
- Every card is linkable as `#<void-id>` (unique per page, X5); `#zone-<zoneId>` opens the first spot in that zone.
- Spots are numbered front to rear (`layOutSpots` in `src/lib/spots.ts`): the order of the Previous and Next arrows, and the numbers on the printed sheet.

## 6. Hazard and zone metadata (code contract)

```ts
// src/lib/hazards.ts
export const HAZARDS: Readonly<Record<SafetyHazard, {
  label: string;
  severity: 1 | 2 | 3 | 4 | 5 | 6 | 7;  // §3.2
  tone: "danger" | "warning" | "none";   // banner colour: red for severity 1–3, amber for 4–6
  caution: string;                       // standard copy, printed on every card with this hazard
}>>;

/** The one warning line on screen: null without an airbag, high-voltage, fuel or hot-part hazard. */
export function hazardLine(hazards, accessLevel): { kind: "voltage" | "alert"; names: string; text: string } | null;
```

**Warning line** (on screen): the serious hazards of the void by severity, then what not to do about the most severe. "Airbag here. Don't pry or unplug.", "High voltage. Look, don't touch.", "High voltage nearby. Don't touch orange cables." when the spot opens by hand, "Fuel lines. No prying, no sparks.", "Hot parts. Let them cool.". `kind` picks a bolt or a triangle. The spot's name on the drawing has the same icon, and names the hazards for screen readers. `blind_reach_sharps` and `sharp_sheet_metal` give no line: the steps and the printed banner cover them.

Caution copy, for the printed banner (needs maintainer review):

| Hazard | Caution |
|---|---|
| `ev_high_voltage` | High-voltage system. Do not cut, pierce, probe or disconnect orange cables or battery components. It may stay energized after shutdown: follow the OEM emergency response guide; if unknown, treat as live. |
| `srs_airbag_wiring` | Airbag/SRS components nearby. Do not strike, probe or unplug modules, sensors or yellow connectors. Modules can deploy after power-off: follow OEM guidance; if unknown, treat as live. |
| `fuel_lines` | Fuel lines or tank nearby. No cutting, prying or spark sources. Stop if you smell fuel or see a leak. |
| `hot_components` | Exhaust, engine or electrical parts may be hot. Let them cool; wear gloves. |
| `blind_reach_sharps` | Blind space. Look before you reach: light, mirror or borescope first. Hidden needles or blades may be present. |
| `sharp_sheet_metal` | Unfinished sheet-metal edges. Wear cut-resistant gloves. |
| `none_noted` | No specific hazard documented for this location. Use standard precautions. |

Zone, category, access, tool, verification, origin and body-type labels live in `src/lib/labels.ts`.

**Drawing contract** (`src/lib/vehicle-bodies.ts`, `src/lib/spots.ts`, `src/components/CarDrawing.tsx`, `src/components/SpotStage.tsx`, on vehicle and guide pages): one vehicle per body type, seen from above with the front at the top, not to scale. `ev_hybrid` uses the sedan in its own color; its icon on the home page adds a lightning bolt.

- `layOutSpots(voids, bodyType)` gives each void its boxes from `pin.area`, `pin.otherArea` and `pin.side`, a side of the drawing for its name, and a row. Voids that would be drawn in the same place divide it, whichever of their two areas it is. A box for a `not_stated` side is centered, or on both doors, and on a vehicle dashed. The build fails when a side has more than 10 names or a place too many spots to press.
- Names stand on `LABEL_ROWS` rows as tall as the drawing, at least `LABEL_STEP` units apart: 44 px on a 320 px screen. A name goes to the side its spot is on; the rest go to the side with fewer. The view grows when a side has more names than the vehicle is long. That makes room for `MAX_SPOTS` (20).
- Each name is an `<a href="#<void-id>">`, the keyboard and screen-reader control; the drawing itself is `aria-hidden`, and pressing a mark does the same as its name. Marks are grouped in one `<g data-zone="…">` per zone, larger ones first so a small one is never covered.
- Tests check, for every body type, area and side, that boxes stay inside the body, and for every committed page that names keep their distance and follow the spots front to rear.

## 7. Build outputs and data version

- **Data version:** `NEXT_PUBLIC_DATA_VERSION` = `<YYYY-MM-DD>+<short commit>` (date only outside git; the date is the UTC build date), set in `next.config.ts`. It is shown in the footer ("Data as of … (UTC)"). The offline cache is keyed by the precache revision instead (below).
- **Build ID:** Next.js writes one into every page and text file, and by default makes up a new one for each build. `next.config.ts` sets it from a hash of the code instead (`src/`, `package-lock.json`, `next.config.ts` and the base path: `src/lib/build/build-id.ts`), so the same code and content export the same bytes. The data version is still in every page, so a build on another day or commit still changes each of them.
- **`prebuild`** runs `validate:content`. **`postbuild`** flattens segment prefetch files that Next.js exports as folders on Windows (`src/lib/build/flatten-segments.ts`); without it, client-side navigation to nested routes renders an empty page. It does nothing on Linux. It then writes a Content-Security-Policy `<meta>` right after `<meta charset>` in every exported HTML file (`src/lib/build/csp.ts`): `default-src 'self'; script-src 'self' <hashes>; object-src 'none'; frame-src 'none'; base-uri 'self'; form-action 'none'`, where the hashes are the SHA-256 of that page's inline scripts. Only Next.js's own inline scripts (RSC payload, chunk bootstrap) and the exact theme script are hashed. The step fails the build on any other inline script, a page with no charset meta, a script before it, or an inline style, and then re-checks every page. `npm run check:csp` runs the same check on an existing `out/` (CI runs it after the build; run it before any deploy). A `<meta>` policy cannot set `frame-ancestors` or reporting, and does not cover `sw.js`, `icon.svg` or a host's own error pages. Last, it writes the precache manifest into `out/sw.js` (`src/lib/build/precache.ts`). The manifest lists every served file except `sw.js`, host configuration (`_headers`, `_redirects`), `404.html` and the not-found folders a trailing-slash export also writes (`404/`, `_not-found/`) (some hosts do not serve them at their own URL, and the app never links to them), and dot-files such as `.nojekyll`, each as a scope-relative URL (`index.html` files at their folder URL) with its SHA-256 `integrity`, sorted. It also has a revision: the first 16 hex digits of a SHA-256 over every listed URL and integrity. The step fails on a file name with characters other than letters, digits and `. _ ~ $ -`, since a browser could request it under a different URL. It also fails unless `public/sw.js` holds exactly one `/* @precache-manifest */ null;` placeholder ending its line, and then re-checks the manifest against the export. `npm run check:offline` runs that check on an existing `out/` (CI runs it; run it before any deploy).
- **Search dataset:** built at build time (`buildSearchDataset`) and passed to the home page's client search as props, so it ships inside the page and works offline with it.
- **PWA:** `/manifest.webmanifest`, `/icon.svg`, and a hand-written `/sw.js` (tests: `tests/build/service-worker.test.ts`) registered at the base path. On install it downloads every file in its precache manifest into a cache named `clearsweep-<revision>`. Up to 6 downloads run at a time, each with `cache: "reload"`, its `integrity`, and `redirect: "error"`. A failed or mismatched download fails the install and stops the remaining downloads; the next visit's update check retries and keeps files already saved. An update first looks for each file in the earlier `clearsweep-` caches: one whose SHA-256 equals the new `integrity` is copied, and only the others are downloaded, so the saved bytes are the same as after a full download (a copied file keeps the response headers it was first saved with). If an earlier cache cannot be read, its files are downloaded. The host must serve every file byte for byte (no HTML rewriting, minification or injected scripts), or every install fails its integrity check (README, Deployment). The first install takes over at once (`skipWaiting`). Every in-scope GET or HEAD (Next.js link prefetching sends HEAD) is answered from that cache by its exact address without the query string (never with `ignoreSearch`, which makes Chromium open every saved file on a worker's first lookup: about 0.1 s in Chrome, but seconds where a virus scanner checks each file). A page address without its trailing slash is redirected to the saved page. Anything else goes to the network without being stored. The worker never caches a response because it was requested, so the offline copy is the same on every device and records no browsing. An offline navigation to an address outside the copy gets a short "not available offline" page with a locked-down policy. Any change to the export changes the revision and so `sw.js` itself; the browser installs the new worker in the background, and a "Reload" prompt appears. Other `clearsweep-` caches, including those of earlier versions, are deleted on activate. Before "Reload" hands over, the page is held still and asks the worker in use for a quiet moment (`src/lib/take-update.ts`): the worker answers once 250 ms have passed without a request, or after 2 seconds at most. Without it, Chrome keeps the old worker for about 30 seconds after its last request, so "Reload" during a scroll seemed to do nothing. "Reload" then makes the new worker take over, and open pages reload themselves. A page still loading at that moment belongs to the old build, whose files are gone, so 2 seconds later the new worker opens again every page it did not answer itself. It keeps the ids of the pages it answered in memory only, never their addresses. There is no background sync, no push, and no other permission.

## 8. Search

### 8.1 Index documents

```ts
// src/lib/search-dataset.ts
type SearchDoc = {
  id: string;            // "make:<make>" | "model:<make>/<model>" | "vehicle:<profile id>" | "baseline:<id>"
  kind: "make" | "model" | "vehicle" | "baseline";
  title: string;
  subtitle: string;
  names: string;         // display words, tokenized normally
  keys: string;          // compact name keys + aliases.json aliases for this entry, space-separated
  makeKeys: string;      // compact make name + make aliases (model and vehicle entries)
  href: string | null;
  bodyType: BaselineId | null;
  yearStart: number | null;
  yearEnd: number | null;
  profileRanges: [number, number | null][]; // model entries: years their profiles cover
};
```

One document per registry make, registry model (with or without profiles), vehicle profile, and baseline. Aliases are expanded at build time: each alias becomes a key on its target entry.

### 8.2 Normalization and aliases

```ts
export const compact = (s: string) =>
  s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]/g, "");
```

- Names are indexed in compact form, so `F-150`, `f 150` and `f150` all hit `f150`, and `CR-V`, `cr v` and `crv` all hit `crv`. No alias is needed for these.
- Aliases come from `content/aliases.json` (§4.9). They are mainly for slang and abbreviations that normalization cannot produce: make `chevrolet` ← `chevy`; baseline `pickup` ← `truck`; baseline `ev_hybrid` ← `electric`, `phev`. Common spellings that normalization already covers (`f150`, `crv`) may be listed as documentation, but an alias identical to its target's name is rejected (X8).
- **Query processing** (`parseQuery` in `src/lib/search.ts`): the query is lowercased, accents and punctuation are stripped, and it is split into words. A word matching `^(19|20)\d{2}$` within the model-year range becomes the year filter. A word of 4+ letters without digits that is not, and does not begin, any indexed word is corrected when swapping one pair of neighboring letters gives an indexed word ("grnad" → "grand"; `correctSwap`). An entry then matches when it matches **every** word, or the words joined into one compacted string (in `keys` or `names`, exact or as a prefix, never fuzzy: "f 150", "rav 4", "town and country"), or, when the first one or two words are a make name or make alias, the rest joined up within that make ("chevy silverado 1500"). So "dodge charger" never lists another Dodge's profile. When nothing matches but some of the words are a model's full name or alias, the result is what that name alone finds, within the makes the query names (`namedModelMatches`): the other words only order that model's own entries ("civic lx 10th" lists the 10th-generation Civic first), and a word none of them has is passed over ("grand caravan sxt"). They never bring in another model ("accord ex" is not the Expedition) or hide a generation ("f150 crew cab"). When no model is named in full, the longest runs of neighboring words that do match are used; a run naming only a make never counts. Failing that ("dodge dart", a model not in the registry), the query falls back to make and body-type guide entries only, never to a vehicle profile. With a year, `vehicle` entries whose range does not contain it do not match in any of these steps, so a word that only another generation's label has ("2019 tacoma hybrid") is passed over like an unknown one; a matching model then carries a note ("No page for 2009. We have 2011–2020.").

### 8.3 MiniSearch options

```ts
fields: ["names", "keys", "makeKeys"],
search: {
  prefix: term.length >= 2,
  fuzzy: term.length <= 3 ? 0 : term.length <= 7 ? 1 : 2,   // edit distance
  boost: { keys: 3, names: 2, makeKeys: 1 },
  combineWith: "AND",          // every word; the compacted and make-first searches use keys and names only, fuzzy off
}                              // fallback for a multi-word query with no match: "OR", make and baseline entries only
```

Scores are weighted by kind (`vehicle` 1.4, ×1.5 when the year matches; `model` 1; `make` 0.9; `baseline` 0.8). An entry found by several of the searches keeps its best score. Generations of one model share the model's best score, and the newest is listed first. A model entry is dropped when one of its profiles is already listed. At most 8 results are returned.

### 8.4 Delivery

The dataset is plain JSON built at build time and passed as props to the home page's search component (`src/components/Omnibox.tsx`), which builds the MiniSearch index in the browser. Queries never leave the device.

## 9. Routes

| Route | Generated from | Shows |
|---|---|---|
| `/` | — | Search, the six body types, the makes, and the vehicles of the one chosen (`#suv`, `#make-<make>`) |
| `/about/` | all content (counts) | About and sources (PRD FR-9): disclaimer, then closed sections: knowledge model, where a card comes from, verification levels, sourcing policy, data version and coverage counts, scope, privacy, licenses |
| `/baselines/[bodyType]/` | the 6 baselines | Body-type guide: drawing and cards |
| `/vehicles/[make]/[model]/[gen]/` | vehicle profiles | Vehicle page: drawing and cards; `[gen]` = file basename, e.g. `2011-2020-gen5` |
| a vehicle page's old address | `public/vehicles/…/index.html` | Forwarding page: leads to the page that replaced it |
| `/manifest.webmanifest`, `/sw.js`, `/icon.svg`, `/icon-192.png`, `/icon-512.png`, `/apple-touch-icon.png` | — | PWA |
| `/sitemap.xml` | `src/app/sitemap.ts` (`force-static`) | Home, About, the 6 guides and every profile, under `NEXT_PUBLIC_SITE_URL`; empty when that is unset |
| `/robots.txt`, `/_headers` | `public/` | Crawler rules (allow all); edge security headers for Cloudflare Pages and Netlify |

The home page covers what per-make and per-model pages would show. Unknown paths get the app's own 404 page.

A profile's address is its file path. When a published profile is renamed or moves to another model, leave a forwarding page at the old address: a small static file with one relative link to the new page, a `<noscript>` refresh, and `/forward.js`, which keeps the `#<void-id>`. So keep the void ids too. `tests/build/forwarding-pages.test.ts` checks that each one leads to a page that exists.

Deep links: `#<void-id>` for a card and `#zone-<zoneId>` for a zone's first card, on guide and vehicle pages.

Vehicle pages serialize only their own (vehicle and platform) cards. The baselines are in the client JavaScript instead, one script per body type with its guide and the EV/Hybrid overlay (`src/lib/guides/`). `GuideSheet` loads the page's one (`loadGuideFiles` in `src/lib/baseline-voids.ts`) and renders the inherited cards for print with `resolveGuideVoids` from `src/lib/resolve.ts`, the same function the build uses, so the static HTML still holds every card. If that script does not arrive, the page stays as its static HTML, where names still open their cards as links, and tries again. Guide pages serialize their own cards and load none of it. Every dynamic route uses `generateStaticParams` with `dynamicParams = false`.

## 10. Validation

Per-file rules run as Zod `superRefine`s (`src/schemas/`). Cross-file rules run in `src/lib/content/checks/`, through `validate:content`, `build` and `tests/content/`. Each rule has a failing-fixture test.

Order: every file is read and parsed against the schema for its location, and X9 scans the raw JSON (or the raw text, when the JSON is invalid). Cross-file rules run only once every file passes on its own, so one broken file does not cascade into misleading cross-file errors. Within one object, refinements (V3–V13) run only when its fields have the right basic types, though an unknown key (V1) does not stop them.

Besides the rule codes below, reports use:
- `schema`: a basic type, length or enum failure. A missing zone key in a baseline is reported here, at `zones.<zoneId>`.
- `json`: unreadable or invalid JSON, or nesting more than 32 levels deep. Messages give only line and column, never file text.
- `layout`: an error for a file outside the locations in §2 or a missing content root; a warning for ignored entries (symlinks, which are never followed, and files that are neither `.json` nor `.md`).

### 10.1 Per file

| # | Rule |
|---|---|
| V1 | Objects are `.strict()`: unknown keys fail (catches typos) |
| V2 | `schemaVersion === 3` |
| V3 | `safetyHazards`: at least 1, unique; `none_noted` only on its own |
| V4 | `verificationLevel` is compatible with the type of `source` and of every `additionalSources` entry (§3.9) |
| V5 | `Source`: `oem_*` / `general_reference` have `url` or `reference` and no `noteId`; `field_note` has `noteId` and no `url`; URLs are `https://` |
| V6 | `fastenerNotes` only when `verificationLevel === "oem_documented"` |
| V7 | `appliesTo.years.start ≤ end`; `tools` unique; void `id`s unique in the file, and clear of the page's own anchors (`main`, `theme-init`, `zone-…`, `name-…`, `…-name`) |
| V8 | Baselines: `zones` has all six keys; every void is `general_anatomy`; every zone of a body baseline has ≥ 1 void, while the `ev_hybrid` overlay needs ≥ 1 void overall (it covers only zones with typical high-voltage parts, and its zone overviews say where there is nothing to add); `overlay` present only and always on `ev_hybrid`; body baselines have `silhouette === id` |
| V9 | Platforms and vehicles: every void is `oem_documented` or `community_verified` |
| V10 | Vehicles: `powertrains` unique; `yearEnd` is `null` or ≥ `yearStart`; `identitySources` are all `oem_*`; `appliesTo.powertrains` ⊆ `powertrains`; `appliesTo.years` inside the generation range; `excludedPlatformVoids` only with `platformId` |
| V11 | Aliases: each entry targets exactly one of a make, a make + model, or a baseline |
| V12 | One citation per document: within one void, no two of `source` and `additionalSources` share a URL. URLs are compared after parsing, ignoring the `#fragment` and the case of the host. Merge a repeat into one citation whose `reference` lists every section and page (for example `"Storage, p. 12; Airbags, p. 64"`, within the 240-character limit). The error names the void id and the repeated URL |
| V13 | `pin.area` belongs to the void's `zone` and has that `side` (§3.10); `pin.otherArea`, if any, is another area of the same zone |

### 10.2 Cross-file

| # | Rule |
|---|---|
| X1 | File paths match ids: baseline file name = `id`; platform file name = `id`; vehicle path = `id`, directories = `make`/`model`, basename years = `generation` years (`present` ⇔ `null`) |
| X2 | All six baseline files exist. Files that depend on a missing one are flagged too: registry models and profiles by `bodyType`, and profiles with `Hybrid` or `EV` for `ev_hybrid` |
| X3 | Every profile's `make` and `model` exist in the registry. A missing `registry/makes.json` is an error for each profile, otherwise a warning |
| X4 | `platformId` resolves; the platform's `bodyTypes` include the profile's `bodyType`; every `excludedPlatformVoids` id exists in that platform |
| X5 | Void ids are unique on every page, because each card is linkable as `#<void-id>`: a profile's ids do not collide with its platform's; baseline void ids are unique across all baselines; and no platform or profile void reuses a baseline void id |
| X6 | Every profile resolves to ≥ 1 vehicle or platform void |
| X7 | Generation ranges of one model do not overlap |
| X8 | Registry: unique make ids; model ids and `compact()`ed model names unique within a make. Names (makes, models, baselines) must keep at least one letter or digit after `compact()`, and two makes, or two baselines, may not share a compacted name. The same model name under two different makes is allowed. `aliases.json`: every alias points to an existing make, model or baseline; after `compact()` it is not empty, not shared with another alias, and not equal to a different make's, model's or baseline's name; and it is not identical (ignoring case) to its own target's name |
| X9 | PII guard on the raw JSON of every file, including files that fail their schema, and on the raw text of invalid JSON. String values, numbers and object keys must not contain a VIN-like token (17 of `[A-HJ-NPR-Z0-9]`, case-insensitive, with at least one digit, not inside a longer alphanumeric run), an email address, or a North American phone number (separated, `(555) 123-4567`, or 10 bare digits). A GUID (`8-4-4-4-12` hex digits, as in some OEM document addresses) is skipped, because its last group can hold ten digits in a row. Reports name the kind and location of a match, never the matched text; PII-like keys show as `<redacted key>`. There is no allowlist: if a legitimate OEM part or document number trips X9, raise it in review |
| X10 | Warning (not error): a platform that no profile references |
| X11 | The spots on one page fit its drawing, at most 20 (`MAX_SPOTS`): a baseline's own, or a profile's with its platform's (minus `excludedPlatformVoids`) |

## 11. Examples (illustrative only, not content)

### 11.1 Baseline void

```json
{
  "id": "spare-tire-well",
  "title": "Spare tire well",
  "zone": "cargo_trunk_quarters",
  "category": "oem_storage",
  "locationPath": ["Trunk", "Under the floor cover", "Spare tire well"],
  "pin": { "area": "cargo_area", "side": "center", "label": "Spare tire well" },
  "brief": "Lift the trunk floor cover.",
  "summary": "Recessed well under the trunk floor cover that holds the spare tire or inflator kit.",
  "safetyHazards": ["blind_reach_sharps", "sharp_sheet_metal"],
  "accessLevel": "no_tools",
  "inspectionSteps": [
    "Lift the trunk floor cover by its handle or edge.",
    "Light the whole well before reaching in; check under and around the spare.",
    "Compare the cover and liner fit with factory fit."
  ],
  "normalIndicators": ["Spare and tools sit in their molded positions"],
  "anomalyIndicators": ["Non-factory fasteners", "Fresh adhesive or sealant", "Floor cover sits higher than normal"],
  "tools": ["flashlight", "cut_resistant_gloves"],
  "verificationLevel": "general_anatomy",
  "source": {
    "type": "general_reference",
    "title": "<published reference supplied by the maintainer>",
    "reference": "<chapter / section>",
    "accessedDate": "2026-12-07"
  },
  "lastVerified": "2026-12-07"
}
```

### 11.2 Vehicle generation profile

`content/vehicles/example-make/example-model/2019-2024-gen3.json`

```json
{
  "schemaVersion": 3,
  "id": "example-make/example-model/2019-2024-gen3",
  "make": "example-make",
  "model": "example-model",
  "generation": { "label": "3rd generation", "yearStart": 2019, "yearEnd": 2024 },
  "bodyType": "suv",
  "powertrains": ["ICE", "Hybrid"],
  "platformId": "example-platform",
  "identitySources": [
    {
      "type": "oem_press_material",
      "title": "2019 Example Model press kit",
      "publisher": "Example Motor Co.",
      "url": "https://example.com/press/example-model-2019",
      "accessedDate": "2026-12-07"
    }
  ],
  "voids": [
    {
      "id": "rear-underfloor-bin",
      "title": "Rear cargo underfloor bin",
      "zone": "cargo_trunk_quarters",
      "category": "oem_storage",
      "locationPath": ["Cargo area", "Floor", "Underfloor bin"],
      "pin": { "area": "cargo_area", "side": "not_stated", "label": "Underfloor bin" },
      "brief": "Lift the cargo floor panel, then the bin liner.",
      "summary": "OEM storage bin under the rear cargo floor panel.",
      "safetyHazards": ["blind_reach_sharps"],
      "accessLevel": "no_tools",
      "inspectionSteps": [
        "Lift the cargo floor panel.",
        "Lift out the bin liner by hand and inspect beneath it."
      ],
      "appliesTo": { "powertrains": ["ICE"] },
      "verificationLevel": "oem_documented",
      "source": {
        "type": "oem_owners_manual",
        "title": "2019 Example Model Owner's Manual",
        "publisher": "Example Motor Co.",
        "reference": "Storage, p. 312",
        "accessedDate": "2026-12-07"
      },
      "lastVerified": "2026-12-07"
    }
  ],
  "lastReviewed": "2026-12-07"
}
```

### 11.3 Platform

`content/platforms/example-platform.json`

```jsonc
{
  "schemaVersion": 3,
  "id": "example-platform",
  "name": "Example Platform",
  "description": "Shared unibody platform used by several Example Motor Co. crossovers.",
  "bodyTypes": ["suv"],
  "voids": [ /* Void objects as in §4.3: oem_documented or community_verified only */ ],
  "lastReviewed": "2026-12-07"
}
```

### 11.4 Registry and aliases

`content/registry/makes.json`

```jsonc
{
  "schemaVersion": 3,
  "makes": [
    { "id": "chevrolet", "name": "Chevrolet", "models": [] },          // no models listed yet
    {
      "id": "ford",
      "name": "Ford",
      "models": [{ "id": "f-150", "name": "F-150", "bodyType": "pickup" }]
    }
  ]
}
```

`content/aliases.json`

```jsonc
{
  "schemaVersion": 3,
  "aliases": [
    { "alias": "chevy", "make": "chevrolet" },                      // slang → make
    { "alias": "f150", "make": "ford", "model": "f-150" },          // spelling → model (compact() also covers it)
    { "alias": "truck", "baseline": "pickup" }                      // word → body-type guide
  ]
}
```

## 12. Versioning and migrations

- Adding an optional field does not change `schemaVersion`.
- A breaking change (renaming or removing a field, changing an enum, tightening a rule that existing content fails) bumps `schemaVersion`, adds `docs/migrations/NNNN-<name>.md`, migrates every content file in the same PR, and updates this document.
- Changing `ZoneId` or `SafetyHazard` is always breaking. It must also update the SVG drawing, `src/lib/labels.ts` / `src/lib/hazards.ts`, the print stylesheet, and PRD.md.
