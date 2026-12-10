import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  PRECACHE_MARKER,
  applyPrecacheManifest,
  buildPrecacheManifest,
  checkPrecacheManifest,
  injectPrecacheManifest,
  precacheUrl,
  readPrecacheManifest,
  type PrecacheManifest,
} from "@/lib/build/precache";
import { useTempExports } from "../support/temp-export";

const WORKER = `const SCOPE = self.registration.scope;\nconst PRECACHE = ${PRECACHE_MARKER} null;\n`;
const REVISION = /^[0-9a-f]{16}$/;
// Published SHA-256 test vector (base64) of the empty string.
const EMPTY_INTEGRITY = "sha256-47DEQpj8HBSa+/TImW+5JCeuQeRkm5NMpJWZG3hSuFU=";

const EXPORT = {
  "index.html": "<html>home</html>",
  "index.txt": "home payload",
  "about/index.html": "<html>about</html>",
  "baselines/suv/__next.baselines.$d$bodyType.__PAGE__.txt": "segment",
  "_next/static/chunks/app.js": "js",
  "empty.txt": "",
  "manifest.webmanifest": "{}",
  "sw.js": WORKER,
} as const;

const EXPORT_URLS = [
  "",
  "_next/static/chunks/app.js",
  "about/",
  "baselines/suv/__next.baselines.$d$bodyType.__PAGE__.txt",
  "empty.txt",
  "index.txt",
  "manifest.webmanifest",
];

const MANIFEST: PrecacheManifest = {
  revision: "0123456789abcdef",
  files: [
    { url: "", integrity: EMPTY_INTEGRITY },
    { url: "about/", integrity: EMPTY_INTEGRITY },
  ],
};

const urlsOf = (manifest: PrecacheManifest | undefined) => manifest?.files.map((file) => file.url);

describe("precacheUrl", () => {
  it("serves index.html files at their folder URL, as trailingSlash exports do", () => {
    expect(precacheUrl("index.html")).toBe("");
    expect(precacheUrl("about/index.html")).toBe("about/");
    expect(precacheUrl("vehicles/example-make/example-model/2019-present-gen1/index.html")).toBe(
      "vehicles/example-make/example-model/2019-present-gen1/",
    );
  });

  it("keeps other files at their own path", () => {
    expect(precacheUrl("404.html")).toBe("404.html");
    expect(precacheUrl("about/index.txt")).toBe("about/index.txt");
    expect(precacheUrl("baselines/suv/__next.baselines.$d$bodyType.__PAGE__.txt")).toBe(
      "baselines/suv/__next.baselines.$d$bodyType.__PAGE__.txt",
    );
  });

  it("refuses file names a browser would request under a different URL", () => {
    expect(() => precacheUrl("docs/a b.txt")).toThrow(/not safe/);
    expect(() => precacheUrl("docs/a#b.txt")).toThrow(/not safe/);
    expect(() => precacheUrl("docs/a?b.txt")).toThrow(/not safe/);
    expect(() => precacheUrl("docs/[slug].txt")).toThrow(/not safe/);
  });
});

describe("injectPrecacheManifest and readPrecacheManifest", () => {
  it("replaces the placeholder with the manifest and reads it back", () => {
    const built = injectPrecacheManifest(WORKER, MANIFEST);

    expect(built).toContain(`${PRECACHE_MARKER} ${JSON.stringify(MANIFEST)};\n`);
    expect(readPrecacheManifest(built)).toEqual(MANIFEST);
  });

  it("replaces an earlier manifest, so running the step twice is safe", () => {
    const smaller = { ...MANIFEST, files: MANIFEST.files.slice(0, 1) };
    const rebuilt = injectPrecacheManifest(injectPrecacheManifest(WORKER, MANIFEST), smaller);

    expect(readPrecacheManifest(rebuilt)).toEqual(smaller);
  });

  it("refuses a worker without exactly one placeholder ending its line", () => {
    expect(() => injectPrecacheManifest("const PRECACHE = null;", MANIFEST)).toThrow(/placeholder/);
    expect(() => injectPrecacheManifest(`${WORKER}${WORKER}`, MANIFEST)).toThrow(/placeholder/);
    expect(() => injectPrecacheManifest(`const PRECACHE = ${PRECACHE_MARKER} null; const other = {};\n`, MANIFEST)).toThrow(/placeholder/);
  });

  it("reads nothing from an unbuilt or malformed worker", () => {
    expect(readPrecacheManifest(WORKER)).toBeUndefined();
    expect(readPrecacheManifest(`const PRECACHE = ${PRECACHE_MARKER} {"revision":"x","files":[]};`)).toBeUndefined();
    expect(readPrecacheManifest(`const PRECACHE = ${PRECACHE_MARKER} {"revision":"0123456789abcdef","files":[""]};`)).toBeUndefined();
    expect(readPrecacheManifest(`const PRECACHE = ${PRECACHE_MARKER} {not json};`)).toBeUndefined();
  });

  it("matches the placeholder in the real service worker", () => {
    const source = fs.readFileSync(path.join(process.cwd(), "public", "sw.js"), "utf8");

    expect(readPrecacheManifest(injectPrecacheManifest(source, MANIFEST))).toEqual(MANIFEST);
  });
});

describe("buildPrecacheManifest", () => {
  const { makeOut, write } = useTempExports("clearsweep-precache-");

  it("lists every exported file except the worker itself, in a stable order", () => {
    const manifest = buildPrecacheManifest(makeOut(EXPORT));

    expect(urlsOf(manifest)).toEqual(EXPORT_URLS);
    expect(manifest.revision).toMatch(REVISION);
  });

  it("gives each file the SHA-256 integrity of its contents", () => {
    const manifest = buildPrecacheManifest(makeOut(EXPORT));

    expect(manifest.files.find((file) => file.url === "empty.txt")?.integrity).toBe(EMPTY_INTEGRITY);
    expect(manifest.files.every((file) => /^sha256-[A-Za-z0-9+/]{43}=$/.test(file.integrity))).toBe(true);
  });

  it("leaves out files a host may not serve as-is: host configuration and 404.html", () => {
    const out = makeOut({
      ...EXPORT,
      ".nojekyll": "",
      "_headers": "/*\n  X-Frame-Options: DENY",
      ".well-known/security.txt": "x",
      "404.html": "<html>not found</html>",
    });

    expect(urlsOf(buildPrecacheManifest(out))).toEqual(EXPORT_URLS);
  });

  it("never precaches the edge headers file, which hosts read and do not serve", () => {
    const out = makeOut({ ...EXPORT, "_headers": "/*\n  X-Content-Type-Options: nosniff\n/sw.js\n  Cache-Control: no-cache" });

    expect(urlsOf(buildPrecacheManifest(out))).not.toContain("_headers");
    expect(urlsOf(buildPrecacheManifest(out))).toEqual(EXPORT_URLS);
  });

  it("leaves out the crawler files robots.txt and sitemap.xml, which no offline page uses", () => {
    const out = makeOut({ ...EXPORT, "robots.txt": "User-agent: *\nAllow: /\n", "sitemap.xml": "<urlset/>" });

    expect(urlsOf(buildPrecacheManifest(out))).toEqual(EXPORT_URLS);
  });

  it("leaves out the folders a trailingSlash export writes for the not-found page: 404/ and _not-found/", () => {
    const out = makeOut({
      ...EXPORT,
      "404/index.html": "<html>not found</html>",
      "_not-found/index.html": "<html>not found</html>",
      "_not-found/index.txt": "payload",
      "_not-found/__next._tree.txt": "tree",
    });

    const urls = urlsOf(buildPrecacheManifest(out)) ?? [];
    expect(urls.filter((url) => url.startsWith("404/") || url.startsWith("_not-found/"))).toEqual([]);
    expect(urls).toEqual(EXPORT_URLS);
  });

  it("changes the revision when any listed file changes, and only then", () => {
    const out = makeOut(EXPORT);
    const before = buildPrecacheManifest(out).revision;

    write(out, "sw.js", `${WORKER}// edited`);
    expect(buildPrecacheManifest(out).revision).toBe(before);

    write(out, "about/index.html", "<html>about, corrected</html>");
    expect(buildPrecacheManifest(out).revision).not.toBe(before);
  });

  it("fails on a file name the worker could not request, naming the file", () => {
    expect(() => buildPrecacheManifest(makeOut({ ...EXPORT, "odd name.txt": "x" }))).toThrow(/odd name\.txt/);
  });

  it("fails when there is no export", () => {
    expect(() => buildPrecacheManifest(path.join(os.tmpdir(), "clearsweep-missing-out"))).toThrow(/not found/);
  });
});

describe("applyPrecacheManifest and checkPrecacheManifest", () => {
  const { makeOut, read, write } = useTempExports("clearsweep-precache-");
  const pagesOnly = () => Object.fromEntries(Object.entries(EXPORT).filter(([name]) => name !== "sw.js"));

  it("writes the manifest into the exported worker and passes its own check", () => {
    const out = makeOut(EXPORT);

    expect(applyPrecacheManifest(out)).toBe(EXPORT_URLS.length);
    expect(urlsOf(readPrecacheManifest(read(out, "sw.js")))).toEqual(EXPORT_URLS);
    expect(checkPrecacheManifest(out)).toEqual([]);
  });

  it("reports a worker that was never built", () => {
    expect(checkPrecacheManifest(makeOut(EXPORT))).toEqual(["sw.js has no precache manifest; run npm run build"]);
  });

  it("reports a missing worker", () => {
    expect(checkPrecacheManifest(makeOut(pagesOnly()))).toEqual(["sw.js not found in the export"]);
    expect(() => applyPrecacheManifest(makeOut(pagesOnly()))).toThrow(/sw\.js not found/);
  });

  it("reports files added or removed after the manifest was written", () => {
    const out = makeOut(EXPORT);
    applyPrecacheManifest(out);

    write(out, "late/index.html", "<html>late</html>");
    fs.rmSync(path.join(out, "index.txt"));

    expect(checkPrecacheManifest(out)).toEqual([
      "not in the precache manifest: /late/",
      "in the precache manifest but not exported: /index.txt",
    ]);
  });

  it("reports files changed after the manifest was written", () => {
    const out = makeOut(EXPORT);
    applyPrecacheManifest(out);

    write(out, "about/index.html", "<html>changed</html>");

    expect(checkPrecacheManifest(out)).toEqual([
      "precache revision is stale: exported files changed after it was written; run npm run build",
    ]);
  });
});
