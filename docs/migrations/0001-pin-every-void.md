# 0001: a pin on every platform and vehicle void

`schemaVersion` 1 → 2.

**What changed**

- X11: every void a profile shows from itself and its platform has a `pin`, at most 20 per profile. Before, a profile had a pin on all of its voids or on none, and at most 12.
- `PinArea` covers all six zones: added `engine_bay`, `overhead`, `front_footwell`, `front_seats`, `behind_front_seats`, `front_doors`, `rear_doors`, `tailgate` and `under_front`.
- `PinSide` gained `both`, for a void whose sources name both sides.
- `pin.otherArea` is a new optional field: a second area of the same zone.
- V13 also checks that the area has the pin's side: a door has no `center`, and the front console has only `center` or `not_stated`.

**Why**

Every vehicle page uses the numbered schematic (docs/PRD.md FR-4), so a void without a pin would have no place on it.

**Migrating a file**

1. Give each platform and vehicle void a `pin` (docs/SCHEMA.md §3.10). Take the side only from the void's cited sources; use `not_stated` when they give none, or when it differs by year or version.
2. Set `"schemaVersion": 2`. Baselines, the registry and the aliases need only this step.
3. Run `npm run validate:content`.
