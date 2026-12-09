# ClearSweep content

JSON content validated by `npm run validate:content` (and by every `npm run build`). The data model and every validation rule are defined in [docs/SCHEMA.md](../docs/SCHEMA.md).

```
content/
├── registry/makes.json                    # makes → models (bodyType); no years
├── aliases.json                           # search slang/abbreviations → make, model or baseline
├── baselines/<baselineId>.json            # sedan, suv, pickup, minivan, cargo_van, ev_hybrid
├── platforms/<platformId>.json            # shared platform voids
└── vehicles/<make>/<model>/<yearStart>-<yearEnd|present>-<gen>.json
```

Before adding anything, read the data-integrity rules in [CLAUDE.md](../CLAUDE.md) and the review checklist in [docs/PRD.md §11](../docs/PRD.md#11-content-operations):

- Every void needs a real `source`, a `verificationLevel` and `safetyHazards`.
- Vehicle-specific facts come only from cited OEM documents or scrubbed maintainer field notes, never from memory.
- No personal data of any kind: no names, emails, phone numbers, locations, plates or VINs.

Licensed CC BY-SA 4.0; see [LICENSE.md](LICENSE.md).
