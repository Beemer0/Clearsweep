# ClearSweep

A free, open-source, read-only field reference of vehicle OEM voids, factory hidden storage compartments, and safety-aware inspection guides for law enforcement officers. US & Canada market vehicles.

- 100% static site: no server, no accounts, no tracking. Search runs on your device.
- Hazards first: every entry leads with its safety hazards.
- Verified or absent: every vehicle-specific fact cites its source and verification level.

**Status:** M1 (foundation). No guidance content has been published yet.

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
npm run build             # validate content, then static export to out/
```

Set `NEXT_PUBLIC_BASE_PATH` (for example `/clearsweep`) when hosting under a sub-path.

## License

Code: [MIT](LICENSE). Content in `content/`: [CC BY-SA 4.0](content/LICENSE.md).
