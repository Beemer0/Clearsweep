import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { inlineScriptHashes } from "@/lib/build/csp";
import { listFiles, toPosixRelative } from "@/lib/build/files";

/**
 * Forwarding pages (public/vehicles/…/index.html) stand at a vehicle page's old address and lead to the
 * page that replaced it. They are plain files with relative links, so these check that the links hold.
 */
const PUBLIC = path.join(process.cwd(), "public");
const ORIGIN = "https://example.com";
const REFRESH = /<noscript><meta http-equiv="refresh" content="0; url=([^"]+)"><\/noscript>/;

const profileFile = (address: string) => path.join(process.cwd(), "content", `${address.replace(/^\/|\/$/g, "")}.json`);

const pages = listFiles(path.join(PUBLIC, "vehicles")).map((file) => ({
  address: `/${toPosixRelative(PUBLIC, path.dirname(file))}/`,
  html: fs.readFileSync(file, "utf8"),
}));

function linkTargets({ address, html }: (typeof pages)[number]): string[] {
  return [...html.matchAll(/<a href="([^"]+)"/g)].map(([, href = ""]) => new URL(href, `${ORIGIN}${address}`).pathname);
}

describe("forwarding pages", () => {
  it("keep the first Grand Cherokee address working", () => {
    expect(pages.map((page) => page.address)).toContain("/vehicles/jeep/grand-cherokee/2011-2020-wk/");
  });

  it.each(pages)("$address leads to one vehicle page that exists, with and without scripts", (page) => {
    const [target = "", ...others] = linkTargets(page);
    const refresh = REFRESH.exec(page.html)?.[1] ?? "";

    expect(others).toEqual([]);
    expect(fs.existsSync(profileFile(target))).toBe(true);
    expect(new URL(refresh, `${ORIGIN}${page.address}`).pathname).toBe(target);
  });

  it.each(pages)("$address is no longer a vehicle page itself", ({ address }) => {
    expect(fs.existsSync(profileFile(address))).toBe(false);
  });

  it.each(pages)("$address runs only the shared script, which the security policy allows", ({ address, html }) => {
    const [, src = ""] = /<script src="([^"]+)"><\/script>/.exec(html) ?? [];

    expect(inlineScriptHashes(html)).toEqual([]);
    expect(new URL(src, `${ORIGIN}${address}`).pathname).toBe("/forward.js");
  });
});
