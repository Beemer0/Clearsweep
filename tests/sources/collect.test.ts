import { describe, expect, it } from "vitest";
import { collectSourceUrls, hostOf } from "@/lib/sources/collect";
import {
  VEHICLE_PATH,
  fieldNoteSource,
  generalSource,
  makeBaseline,
  makeBaselineVoid,
  makePlatform,
  makeVehicle,
  makeVoid,
  oemSource,
} from "../support/factories";

const MANUAL = "https://example.com/manuals/example-model-2019.pdf";
const PRESS = "https://example.com/press/example-model-2019";
const SPEC = "https://example.com/specs/example-platform.html";
const ANATOMY = "https://example.org/wiki/Sedan";
const PLATFORM_PATH = "platforms/example-platform.json";
const BASELINE_PATH = "baselines/sedan.json";

describe("collectSourceUrls", () => {
  it("collects the url of every source, additionalSources and identitySources entry", () => {
    const vehicle = makeVehicle({
      identitySources: [oemSource({ url: PRESS })],
      voids: [makeVoid({ source: oemSource({ url: MANUAL }), additionalSources: [oemSource({ url: SPEC })] })],
    });

    expect(collectSourceUrls([{ relPath: VEHICLE_PATH, data: vehicle }])).toEqual([
      { url: MANUAL, citedIn: [VEHICLE_PATH] },
      { url: PRESS, citedIn: [VEHICLE_PATH] },
      { url: SPEC, citedIn: [VEHICLE_PATH] },
    ]);
  });

  it("lists a url once, with every file that cites it, each file once and in order", () => {
    const vehicle = makeVehicle({
      identitySources: [oemSource({ url: MANUAL })],
      voids: [makeVoid({ source: oemSource({ url: MANUAL }) })],
    });
    const platform = makePlatform({ voids: [makeVoid({ id: "platform-void", source: oemSource({ url: MANUAL }) })] });

    expect(
      collectSourceUrls([
        { relPath: VEHICLE_PATH, data: vehicle },
        { relPath: PLATFORM_PATH, data: platform },
      ]),
    ).toEqual([{ url: MANUAL, citedIn: [PLATFORM_PATH, VEHICLE_PATH] }]);
  });

  it("reads baselines, platforms and vehicles, and nothing else", () => {
    const baseline = makeBaseline("sedan", {
      voids: [makeBaselineVoid("dash_console", { source: generalSource({ url: ANATOMY }) })],
    });
    const stray = { source: oemSource({ url: SPEC }) };

    expect(
      collectSourceUrls([
        { relPath: BASELINE_PATH, data: baseline },
        { relPath: "registry/makes.json", data: stray },
        { relPath: "aliases.json", data: stray },
        { relPath: "notes/vehicles/example.json", data: stray },
      ]),
    ).toEqual([{ url: ANATOMY, citedIn: [BASELINE_PATH] }]);
  });

  it("skips citations without an https url: references only, field notes, http and malformed values", () => {
    const vehicle = makeVehicle({
      identitySources: [oemSource(), oemSource({ url: "http://example.com/manual.pdf" })],
      voids: [
        makeVoid({ source: fieldNoteSource() }),
        makeVoid({ id: "second", source: oemSource({ url: "https://" }), additionalSources: [oemSource({ url: " " })] }),
      ],
    });

    expect(collectSourceUrls([{ relPath: VEHICLE_PATH, data: vehicle }])).toEqual([]);
  });

  it("ignores urls outside source citations and tolerates unexpected shapes", () => {
    const data = {
      url: SPEC,
      homepage: { url: PRESS },
      source: "not an object",
      identitySources: { url: MANUAL },
      additionalSources: [null, 7, "https://example.com/bare-string"],
      voids: [{ source: { url: 42 } }],
    };

    expect(collectSourceUrls([{ relPath: VEHICLE_PATH, data }])).toEqual([]);
  });

  it("returns an empty list when there are no files", () => {
    expect(collectSourceUrls([])).toEqual([]);
  });
});

describe("hostOf", () => {
  it("returns the lower-case host name", () => {
    expect(hostOf("https://Docs.Example.com/a.pdf")).toBe("docs.example.com");
  });

  it("returns an empty string for a value that is not a URL", () => {
    expect(hostOf("not a url")).toBe("");
  });
});
