# ClearSweep

A free, open-source, read-only technical training reference of factory vehicle voids, OEM storage compartments, and safety-aware inspection guides. US & Canada market vehicles.

- 100% static site: no server, no accounts, no tracking. Search runs on your device.
- Hazards first: every entry leads with its safety hazards.
- Verified or absent: every vehicle-specific fact cites its source and verification level.

**Status:** pre-release (0.1). In place: the six body-type guides, search and the make/model/year picker, 18 verified vehicle generation profiles across all five body types (Hybrid and EV profiles also draw on the EV/Hybrid guide) plus one shared platform, the About page, the print field sheet, offline use after one visit, and the Playwright end-to-end suite (M1–M4, M6, most of M5). In progress: the rest of the M5 accessibility pass. Not yet deployed.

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

## Deployment

Deploy only the `out/` folder from `npm run build`, after `npm run check:csp` and `npm run check:offline` pass.

- **Serve `out/` unmodified.** The service worker checks every file it saves for offline use against a SHA-256 hash, and each page's Content-Security-Policy allows only the inline scripts it was built with. Turn off any host feature that rewrites or injects into responses, such as Cloudflare's Rocket Loader and Email Address Obfuscation (or Auto Minify on setups that still have it). Otherwise offline install fails on every device, and injected scripts are blocked.
- **GitHub Pages:** `out/.nojekyll` (from `public/`) turns off Jekyll, which would otherwise drop the `_next/` folder.

## License

Code: [MIT](LICENSE). Content in `content/`: [CC BY-SA 4.0](content/LICENSE.md).
