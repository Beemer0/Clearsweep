import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/**
 * public/_headers (Cloudflare Pages and Netlify format) and public/robots.txt ship as written, so
 * these pin their contents: a typo would silently drop a header at the edge.
 */
const read = (file: string) => fs.readFileSync(path.join(process.cwd(), "public", file), "utf8");

/** Path pattern → header lines, from the indented-block format both hosts use. */
function parseHeaders(text: string): Map<string, Map<string, string>> {
  const rules = new Map<string, Map<string, string>>();
  let current: Map<string, string> | undefined;
  for (const line of text.split(/\r?\n/)) {
    if (line.trim() === "") continue;
    if (!/^\s/.test(line)) {
      current = new Map();
      rules.set(line.trim(), current);
      continue;
    }
    const separator = line.indexOf(":");
    if (current === undefined || separator === -1) throw new Error(`malformed _headers line: ${line}`);
    current.set(line.slice(0, separator).trim(), line.slice(separator + 1).trim());
  }
  return rules;
}

describe("public/_headers", () => {
  const rules = parseHeaders(read("_headers"));

  it("sends the security headers on every path", () => {
    expect(Object.fromEntries(rules.get("/*") ?? [])).toEqual({
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
      "X-Frame-Options": "DENY",
      "Permissions-Policy": "camera=(), microphone=(), geolocation=(), interest-cohort=()",
      "Cross-Origin-Opener-Policy": "same-origin",
      "Cross-Origin-Resource-Policy": "same-origin",
    });
  });

  it("makes browsers revalidate the service worker, so a new offline manifest is found promptly", () => {
    expect(Object.fromEntries(rules.get("/sw.js") ?? [])).toEqual({ "Cache-Control": "no-cache" });
  });

  it("has no other rules", () => {
    expect([...rules.keys()]).toEqual(["/*", "/sw.js"]);
  });
});

describe("public/robots.txt", () => {
  it("allows every crawler everywhere and names no sitemap host", () => {
    expect(read("robots.txt")).toBe("User-agent: *\nAllow: /\n");
  });
});
