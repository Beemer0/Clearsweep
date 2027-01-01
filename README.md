# ClearSweep

A free, open-source, read-only technical training reference of factory vehicle voids, OEM storage compartments, and safety-aware inspection guides. US & Canada market vehicles, in English.

- 100% static site: no server, no accounts, no tracking. Search runs on your device.
- Easy to read: a drawing with every spot named, and one short card at a time. A card starts with a one-line warning where there is an airbag, high voltage, fuel or something hot; the printed sheet has every hazard in full.
- Verified or absent: every vehicle-specific fact cites its source and verification level.

**Live site:** https://beemer0.github.io/Clearsweep/

**Status:** v1.0, live on GitHub Pages. `.github/workflows/pages.yml` builds and deploys it on every push to `main`. Content: 165 verified vehicle generation profiles across all five body types, 11 shared platforms, and 6 universal guides (five body types plus the EV/Hybrid guide). Also in place: search, browsing by body type and make, the About page, the print field sheet, offline use after one visit, and the Playwright end-to-end suite with an axe WCAG 2.2 A/AA audit in dark and light mode. M1–M6 are complete, including the M5 accessibility pass.

## Docs

- [Product requirements](docs/PRD.md)
- [Content schema and validation rules](docs/SCHEMA.md)
- [Content research workflow](docs/CONTENT-WORKFLOW.md): downloading OEM documents and checking every quote against its page
- [Contributor and agent guide](CLAUDE.md)
- Report an inaccuracy or request a profile with the GitHub issue forms in [.github/ISSUE_TEMPLATE](.github/ISSUE_TEMPLATE); pull requests follow the review checklist in [.github/PULL_REQUEST_TEMPLATE.md](.github/PULL_REQUEST_TEMPLATE.md).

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
npm run check:sources     # check every cited source URL still serves its document (needs network)
npm run check:recalls     # list NHTSA recalls that bear on inspecting a profiled vehicle (needs network)
npx playwright install    # once: Chromium, Firefox and WebKit, which the full end-to-end suite needs
npm run test:e2e          # Playwright against the built out/ (run after npm run build)
```

For a quick run in Chromium alone, `npx playwright install chromium` is enough: `npm run test:e2e -- --project=desktop`.

`npm run check:sources` requests every https URL cited in `content/` (HEAD, then a small ranged GET), a few hosts at a time and paced per host. It fails on BROKEN URLs (any 4xx/5xx other than 401/403/429, a DNS or TLS error, a web page URL that now serves something other than a page or PDF, or a host that timed out on 3 URLs in a row) and STUB ones (a `.pdf` URL that returns anything but a PDF, usually a JavaScript redirect page). It also fails if it finds no URLs at all. REDIRECTED and BLOCKED (401/403/429: the site refuses scripted requests) URLs are listed for a manual check. Add `-- --report sources-report.txt` to save the report. `.github/workflows/sources.yml` runs it every Monday and on demand, never on push or pull request, and uploads the report. It never edits `content/`: a replacement URL must come from the maintainer.

`npm run check:recalls` asks NHTSA's public recalls API about every model year of every profile, one question at a time (about 10 minutes for all; `-- --make jeep --model wrangler` checks one). It lists the high-voltage, fire, airbag and fuel recalls, one entry per campaign number, with stop-driving and park-outside ones first; add `--report recalls-report.txt` to save the list. It fails only when a question went unanswered. It never edits `content/`: check a recall in its official Part 573 report before using it on a card.

Set `NEXT_PUBLIC_BASE_PATH` (for example `/clearsweep`) when hosting under a sub-path.

Set `NEXT_PUBLIC_SITE_URL` to the site's origin (for example `https://example.com`, no path) at build time to fill `sitemap.xml` with every page. A sitemap needs absolute URLs, so without it the build writes a valid but empty sitemap; a value that is not an http(s) origin fails the build.

The install icons (`public/icon-192.png`, `icon-512.png`, `apple-touch-icon.png`) are rendered from `public/icon.svg`. After changing the SVG, run `npx tsx scripts/render-icons.ts` (it uses Playwright's Chromium) and commit the PNGs.

## Deployment

Deploy only the `out/` folder from `npm run build`, after `npm run check:csp` and `npm run check:offline` pass.

- **Serve `out/` unmodified.** The service worker checks every file it saves for offline use against a SHA-256 hash, and each page's Content-Security-Policy allows only the inline scripts it was built with. Turn off any host feature that rewrites or injects into responses, such as Cloudflare's Rocket Loader and Email Address Obfuscation (or Auto Minify on setups that still have it). Otherwise offline install fails on every device, and injected scripts are blocked.
- **Edge headers:** `out/_headers` (from `public/`) sets `nosniff`, `no-referrer`, `X-Frame-Options: DENY`, a Permissions-Policy that denies camera, microphone and geolocation, same-origin COOP and CORP, and `Cache-Control: no-cache` on `sw.js` so browsers find a new offline manifest promptly. Cloudflare Pages and Netlify read it; on other hosts, set the same headers in their configuration.
- **GitHub Pages:** `out/.nojekyll` (from `public/`) turns off Jekyll, which would otherwise drop the `_next/` folder.

## License

Code: [MIT](LICENSE). Content in `content/`: [CC BY-SA 4.0](content/LICENSE.md).
