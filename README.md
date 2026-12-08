# ClearSweep

A free, open-source, read-only field reference of vehicle OEM voids, factory hidden storage compartments, and safety-aware inspection guides for law enforcement officers. US & Canada market vehicles.

- 100% static site: no server, no accounts, no tracking. Search runs on your device.
- Hazards first: every entry leads with its safety hazards.
- Verified or absent: every vehicle-specific fact cites its source and verification level.

**Status:** pre-release (0.1). In place: the six body-type guides, search and the make/model/year picker, the first verified vehicle profile, the About page, the print field sheet, offline use after one visit, and the Playwright end-to-end suite (M1–M4, M6, most of M5). In progress: the rest of the M5 accessibility pass. Not yet deployed.

## Docs

- [Product requirements](docs/PRD.md)
- [Content schema and validation rules](docs/SCHEMA.md)
- [Contributor and agent guide](CLAUDE.md)

## Development

Requires Node.js 20.9+ (CI uses the version in `.nvmrc`).

```sh
npm install
npm run dev               # local dev server
npm run validate:content  # validate content/
npm test                  # unit + content validation tests
npm run test:coverage     # tests with the 80% coverage gate
npm run build             # validate content, static export to out/, then CSP and offline precache
npm run check:csp         # verify every page's Content-Security-Policy (run before deploying)
npm run check:offline     # verify the offline precache list (run before deploying)
npx playwright install chromium   # once, for the end-to-end tests
npm run test:e2e          # Playwright against the built out/ (run after npm run build)
```

Set `NEXT_PUBLIC_BASE_PATH` (for example `/clearsweep`) when hosting under a sub-path.

## License

Code: [MIT](LICENSE). Content in `content/`: [CC BY-SA 4.0](content/LICENSE.md).
