import { describe, expect, it } from "vitest";
import type { SourceCheckResult } from "@/lib/sources/check";
import { formatSourceReport, sourceCheckExitCode } from "@/lib/sources/report";

const VEHICLE = "content/vehicles/example-make/example-model/2019-2024-gen3.json";
const PLATFORM = "content/platforms/example-platform.json";
const BASELINE = "content/baselines/sedan.json";

const ok: SourceCheckResult = {
  url: "https://example.com/b",
  citedIn: [PLATFORM, VEHICLE],
  status: "OK",
  detail: "text/html",
};
const broken: SourceCheckResult = {
  url: "https://example.com/a.pdf",
  citedIn: [VEHICLE],
  status: "BROKEN",
  detail: "HTTP 404",
};
const blocked: SourceCheckResult = {
  url: "https://example.org/c.pdf",
  citedIn: [BASELINE],
  status: "BLOCKED",
  detail: "HTTP 403",
};
const redirected: SourceCheckResult = {
  url: "https://example.org/d",
  citedIn: [PLATFORM],
  status: "REDIRECTED",
  detail: "now https://example.org/e",
};
const stub: SourceCheckResult = {
  url: "https://example.net/f.pdf",
  citedIn: [VEHICLE],
  status: "STUB",
  detail: "HTML page instead of a PDF",
};

const row = (pattern: RegExp) => expect.stringMatching(pattern);

describe("formatSourceReport", () => {
  const lines = formatSourceReport([ok, broken, blocked, redirected]);

  it("opens with how many URLs and content files were checked", () => {
    expect(lines[0]).toBe("Source check: 4 unique URLs cited in 3 content files.");
  });

  it("counts every status, zeros included, from OK to BROKEN", () => {
    const start = lines.findIndex((line) => /^Status\s+URLs$/.test(line));
    expect(lines.slice(start + 1, start + 6)).toEqual([
      row(/^OK\s+1$/),
      row(/^REDIRECTED\s+1\s+moved: /),
      row(/^BLOCKED\s+1\s+refused a scripted request: check by hand$/),
      row(/^STUB\s+0\s+fails: /),
      row(/^BROKEN\s+1\s+fails: /),
    ]);
  });

  it("counts statuses per host, hosts in name order, numbers aligned under their headings", () => {
    const start = lines.findIndex((line) => line.startsWith("Host"));
    const table = lines.slice(start, start + 3);

    expect(table).toEqual([
      row(/^Host\s+OK\s+REDIRECTED\s+BLOCKED\s+STUB\s+BROKEN$/),
      row(/^example\.com\s+1\s+0\s+0\s+0\s+1$/),
      row(/^example\.org\s+0\s+1\s+1\s+0\s+0$/),
    ]);
    expect(new Set(table.map((line) => line.length)).size).toBe(1);
  });

  it("lists every URL that is not OK, worst first, with its detail and the files that cite it", () => {
    const start = lines.indexOf("Not OK (3):");
    expect(lines.slice(start, start + 13)).toEqual([
      "Not OK (3):",
      "",
      "BROKEN  https://example.com/a.pdf",
      "  HTTP 404",
      `  cited in ${VEHICLE}`,
      "",
      "REDIRECTED  https://example.org/d",
      "  now https://example.org/e",
      `  cited in ${PLATFORM}`,
      "",
      "BLOCKED  https://example.org/c.pdf",
      "  HTTP 403",
      `  cited in ${BASELINE}`,
    ]);
    expect(lines.join("\n")).not.toContain("https://example.com/b\n");
  });

  it("ends by failing, and says a replacement must come from the maintainer", () => {
    expect(lines.at(-1)).toBe(
      "FAIL: 1 URL is BROKEN or STUB. A replacement URL must come from the maintainer (CLAUDE.md data integrity protocol); this check never edits content/.",
    );
  });

  it("lists each citing file on its own line", () => {
    const report = formatSourceReport([{ ...broken, citedIn: [PLATFORM, VEHICLE] }]);
    expect(report).toEqual(expect.arrayContaining([`  cited in ${PLATFORM}`, `  cited in ${VEHICLE}`]));
  });

  it("counts STUB and BROKEN together in the failure line, in the plural", () => {
    expect(formatSourceReport([broken, stub]).at(-1)).toMatch(/^FAIL: 2 URLs are BROKEN or STUB\./);
  });

  it("passes with no 'Not OK' section when everything is OK, in the singular", () => {
    const report = formatSourceReport([ok]);

    expect(report[0]).toBe("Source check: 1 unique URL cited in 2 content files.");
    expect(report.some((line) => line.startsWith("Not OK"))).toBe(false);
    expect(report.at(-1)).toBe("PASS: no BROKEN or STUB URLs.");
  });

  it("passes, with a reminder, when the only problems need a manual check", () => {
    expect(formatSourceReport([ok, blocked, redirected]).at(-1)).toBe(
      "PASS: no BROKEN or STUB URLs. Check the 2 REDIRECTED or BLOCKED URLs by hand.",
    );
    expect(formatSourceReport([blocked]).at(-1)).toBe(
      "PASS: no BROKEN or STUB URLs. Check the 1 REDIRECTED or BLOCKED URL by hand.",
    );
  });

  it("fails an empty run: finding no citations means the content layout or the collector broke", () => {
    const report = formatSourceReport([]);

    expect(report[0]).toBe("Source check: 0 unique URLs cited in 0 content files.");
    expect(report.at(-1)).toBe("FAIL: no source URLs found in content/. Check the content layout and collectSourceUrls.");
  });
});

describe("sourceCheckExitCode", () => {
  it("fails only on BROKEN or STUB", () => {
    expect(sourceCheckExitCode([ok, blocked, redirected])).toBe(0);
    expect(sourceCheckExitCode([ok, broken])).toBe(1);
    expect(sourceCheckExitCode([stub])).toBe(1);
  });

  it("fails when nothing was checked", () => {
    expect(sourceCheckExitCode([])).toBe(1);
  });
});
