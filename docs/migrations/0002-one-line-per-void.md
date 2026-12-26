# 0002: one line per void, and a place on the drawing for all of them

`schemaVersion` 2 → 3.

**What changed**

- `brief` is a new required field on every void: one line of at most 90 characters on how the spot opens, or where to look when it is look-only.
- `pin` is required on every void, baselines included. V13 no longer rejects it on `general_anatomy` voids. In a baseline its side says where the part typically is.
- `PinArea` gained `pillars`, `rockers`, `cargo_front` and `bumpers`.
- X11 counts the spots on guide pages too: at most 20 per page.
- V7 reserves `main`, `theme-init`, `zone-…`, `name-…` and `…-name` as void ids, instead of the earlier design's anchors.

**Why**

Vehicle and guide pages are now a drawing with every spot named in place, and one short card at a time (docs/PRD.md FR-4 to FR-6). A void needs a place on the drawing and a line that fits the card.

`safetyHazards` is unchanged, and every void still declares all of its hazards. Only the display changed: one line on screen for airbags, high voltage, fuel and hot parts, and every hazard in full in print.

**Migrating a file**

1. Write a `brief` for each void from that card's own text (docs/SCHEMA.md §4.3). Add no fact, side or size the card does not have.
2. Give each baseline void a `pin` (docs/SCHEMA.md §3.10).
3. Set `"schemaVersion": 3`. The registry and the aliases need only this step.
4. Run `npm run validate:content` and `npm test`.
