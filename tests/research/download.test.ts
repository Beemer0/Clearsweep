import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  detectSourceKind,
  downloadSource,
  parseSourceUrl,
  saveSource,
  sourceFileName,
  type DownloadedSource,
  type Fetcher,
} from "@/lib/research/download";
import { omit } from "../support/factories";

const PDF_BYTES = new TextEncoder().encode("%PDF-1.7 placeholder manual");
const MANUAL_URL = "https://example.com/manuals/Example_Model%20Manual.PDF";
const NOW = new Date(2026, 11, 9, 23, 30); // local time, late in the day

function respond(body: BodyInit | null, init: ResponseInit = {}): Fetcher {
  return async () => new Response(body, { status: 200, ...init });
}

/** Answers each requested URL from `routes`, recording every request. */
function routes(table: Readonly<Record<string, () => Response>>): { fetchImpl: Fetcher; requested: string[] } {
  const requested: string[] = [];
  const fetchImpl: Fetcher = async (input, init) => {
    requested.push(input);
    expect(init.redirect).toBe("manual");
    const route = table[input];
    if (route === undefined) throw new Error(`unexpected request to ${input}`);
    return route();
  };
  return { fetchImpl, requested };
}

const redirectTo = (location: string | null, status = 302) => () =>
  new Response(null, { status, headers: location === null ? {} : { location } });

describe("parseSourceUrl", () => {
  it("accepts an https URL", () => {
    expect(parseSourceUrl(MANUAL_URL).hostname).toBe("example.com");
  });

  it.each([
    ["http", "http://example.com/manual.pdf"],
    ["credentials", "https://user:secret@example.com/manual.pdf"],
    ["not a URL", "manual.pdf"],
    ["surrounding spaces", ` ${MANUAL_URL}`],
  ])("rejects %s", (_label, value) => {
    expect(() => parseSourceUrl(value)).toThrow(/https:\/\//);
  });
});

describe("detectSourceKind", () => {
  it("trusts the PDF signature over the declared type", () => {
    expect(detectSourceKind(PDF_BYTES, "application/octet-stream")).toBe("pdf");
    expect(detectSourceKind(PDF_BYTES, "text/html")).toBe("pdf");
  });

  it.each([
    ["text/html; charset=utf-8", "html"],
    ["application/xhtml+xml", "html"],
    ["text/plain", "text"],
    ["application/pdf", "binary"],
    ["application/javascript", "binary"],
    [null, "binary"],
  ] as const)("maps %s without a PDF signature to %s", (contentType, kind) => {
    expect(detectSourceKind(new TextEncoder().encode("<p>hi</p>"), contentType)).toBe(kind);
  });
});

describe("sourceFileName", () => {
  const url = new URL(MANUAL_URL);

  it("derives a safe name from the URL and sets the extension from the kind", () => {
    expect(sourceFileName(url, undefined, "pdf")).toBe("example_model-manual.pdf");
  });

  it("keeps only the base name of a requested name and replaces its extension", () => {
    expect(sourceFileName(url, "../../Run Me.ts", "html")).toBe("run-me.html");
  });

  it("falls back to 'source' when nothing usable is left", () => {
    expect(sourceFileName(new URL("https://example.com/"), "...", "binary")).toBe("source.bin");
  });

  it("caps long names", () => {
    expect(sourceFileName(url, "a".repeat(200), "text")).toBe(`${"a".repeat(80)}.txt`);
  });

  it.each(["con", "NUL", "aux.pdf", "com1", "lpt9", "prn"])("renames the Windows device name %s", (requested) => {
    expect(sourceFileName(url, requested, "pdf")).toBe(`source-${requested.toLowerCase().replace(".pdf", "")}.pdf`);
  });
});

describe("downloadSource", () => {
  it("returns the bytes with their kind, size, SHA-256 and the local access date", async () => {
    const result = await downloadSource(parseSourceUrl(MANUAL_URL), {
      fetchImpl: respond(PDF_BYTES, { headers: { "content-type": "application/pdf" } }),
      now: NOW,
    });

    expect(result).toMatchObject({
      url: MANUAL_URL,
      finalUrl: MANUAL_URL,
      contentType: "application/pdf",
      kind: "pdf",
      size: PDF_BYTES.byteLength,
      sha256: createHash("sha256").update(PDF_BYTES).digest("hex"),
      accessedDate: "2026-12-09",
    });
    expect(Buffer.from(result.bytes).equals(Buffer.from(PDF_BYTES))).toBe(true);
  });

  it("follows https redirects, relative ones included, and records where they ended", async () => {
    const { fetchImpl, requested } = routes({
      [MANUAL_URL]: redirectTo("https://cdn.example.com/files/manual.pdf", 301),
      "https://cdn.example.com/files/manual.pdf": redirectTo("/v2/manual.pdf", 308),
      "https://cdn.example.com/v2/manual.pdf": () => new Response(PDF_BYTES),
    });

    const result = await downloadSource(parseSourceUrl(MANUAL_URL), { fetchImpl, now: NOW });

    expect(result.url).toBe(MANUAL_URL);
    expect(result.finalUrl).toBe("https://cdn.example.com/v2/manual.pdf");
    expect(requested).toHaveLength(3);
  });

  it("refuses a redirect to http without requesting it", async () => {
    const { fetchImpl, requested } = routes({ [MANUAL_URL]: redirectTo("http://example.com/manual.pdf") });

    await expect(downloadSource(parseSourceUrl(MANUAL_URL), { fetchImpl })).rejects.toThrow("redirects to a non-https URL");
    expect(requested).toEqual([MANUAL_URL]);
  });

  it("fails on a redirect without a Location header", async () => {
    const { fetchImpl } = routes({ [MANUAL_URL]: redirectTo(null, 307) });

    await expect(downloadSource(parseSourceUrl(MANUAL_URL), { fetchImpl })).rejects.toThrow("HTTP 307 without a Location");
  });

  it("gives up after too many redirects", async () => {
    const { fetchImpl, requested } = routes({ [MANUAL_URL]: redirectTo(MANUAL_URL) });

    await expect(downloadSource(parseSourceUrl(MANUAL_URL), { fetchImpl })).rejects.toThrow("more than 5 redirects");
    expect(requested).toHaveLength(6);
  });

  it("handles an empty body", async () => {
    const result = await downloadSource(parseSourceUrl(MANUAL_URL), { fetchImpl: respond(null), now: NOW });

    expect(result.size).toBe(0);
  });

  it("fails on an HTTP error status", async () => {
    const fetchImpl = respond("not found", { status: 404 });

    await expect(downloadSource(parseSourceUrl(MANUAL_URL), { fetchImpl })).rejects.toThrow("HTTP 404");
  });

  it("fails before reading when the declared size is over the limit", async () => {
    const fetchImpl = respond(PDF_BYTES, { headers: { "content-length": "1000" } });

    await expect(downloadSource(parseSourceUrl(MANUAL_URL), { fetchImpl, maxBytes: 10 })).rejects.toThrow("over the 10-byte limit");
  });

  it("stops reading once the body passes the limit", async () => {
    await expect(
      downloadSource(parseSourceUrl(MANUAL_URL), { fetchImpl: respond(PDF_BYTES), maxBytes: 10 }),
    ).rejects.toThrow("over the 10-byte limit");
  });
});

describe("saveSource", () => {
  const dirs: string[] = [];
  afterEach(() => {
    for (const dir of dirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
  });

  const source: DownloadedSource = {
    url: MANUAL_URL,
    finalUrl: MANUAL_URL,
    contentType: "application/pdf",
    kind: "pdf",
    bytes: PDF_BYTES,
    size: PDF_BYTES.byteLength,
    sha256: "0".repeat(64),
    accessedDate: "2026-12-09",
  };

  function tempDir(): string {
    const dir = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "clearsweep-sources-")), "nested");
    dirs.push(path.dirname(dir));
    return dir;
  }

  it("writes the file and a provenance sidecar, creating the folder", () => {
    const dir = tempDir();

    const saved = saveSource(dir, "manual.pdf", source);

    expect(saved).toEqual({ file: path.join(dir, "manual.pdf"), sidecar: path.join(dir, "manual.pdf.source.json") });
    expect(fs.readFileSync(saved.file)).toEqual(Buffer.from(PDF_BYTES));
    expect(JSON.parse(fs.readFileSync(saved.sidecar, "utf8"))).toEqual(omit(source, "bytes"));
  });

  it("never overwrites an earlier download", () => {
    const dir = tempDir();
    saveSource(dir, "manual.pdf", source);

    expect(() => saveSource(dir, "manual.pdf", source)).toThrow(/already exists/);
  });

  it("removes the download again when its sidecar cannot be written, so a retry starts clean", () => {
    const dir = tempDir();
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, "manual.pdf.source.json"), "{}");

    expect(() => saveSource(dir, "manual.pdf", source)).toThrow(/already exists/);
    expect(fs.existsSync(path.join(dir, "manual.pdf"))).toBe(false);
  });
});
