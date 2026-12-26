## Summary

<!-- What changes and why. Content PRs cover one vehicle generation or one platform. -->

## Sources

<!-- Content PRs: list every source (title, publisher, HTTPS URL, page or section) and how you checked that it supports each claim, including the `npm run check:quotes` summary (docs/CONTENT-WORKFLOW.md). -->

## Content review checklist (docs/PRD.md §11)

- [ ] Every void has a verified `source` (public OEM documentation for profiles and platforms), a `verificationLevel` and `safetyHazards`, and a `brief` that says nothing its card does not
- [ ] Every source is real, identifiable, and actually supports the claim
- [ ] `identitySources` back the profile's generation, model years, powertrains and platform
- [ ] Hazards checked against the OEM emergency response guide where one exists
- [ ] No fastener or tool sizes unless the void is `oem_documented`
- [ ] Strictly technical factory-anatomy scope: no concealment, build or defeat instructions
- [ ] No personal data (PII): no names, emails, phone numbers, locations, plates, VINs or field-note dates
- [ ] `lastVerified` and `lastReviewed` dates updated

## Checks

- [ ] `npm run validate:content`
- [ ] `npm test`
- [ ] `npm run build`
- [ ] `npm run check:csp`
- [ ] `npm run check:offline`
