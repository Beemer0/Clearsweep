import { describe, expect, it } from "vitest";
import { getCatalog } from "@/lib/catalog";
import { sitemapEntries, sitemapPages } from "@/lib/sitemap";

const PAGES = [{ path: "/" }, { path: "/about/" }, { path: "/vehicles/example-make/example-model/2020-present-gen1/", lastModified: "2026-01-02" }];

describe("sitemapEntries", () => {
  it("is empty when NEXT_PUBLIC_SITE_URL is unset or blank, since a sitemap needs absolute URLs", () => {
    expect(sitemapEntries(undefined, "", PAGES)).toEqual([]);
    expect(sitemapEntries("  ", "", PAGES)).toEqual([]);
  });

  it("joins the site origin, the base path and each page path", () => {
    expect(sitemapEntries("https://example.com", "/clearsweep", PAGES)).toEqual([
      { url: "https://example.com/clearsweep/" },
      { url: "https://example.com/clearsweep/about/" },
      { url: "https://example.com/clearsweep/vehicles/example-make/example-model/2020-present-gen1/", lastModified: "2026-01-02" },
    ]);
  });

  it("accepts a trailing slash on the origin", () => {
    expect(sitemapEntries("https://example.com/", "", [{ path: "/" }])).toEqual([{ url: "https://example.com/" }]);
  });

  it("fails the build on a value that is not an http(s) origin, naming the variable", () => {
    expect(() => sitemapEntries("example.com", "", PAGES)).toThrow(/NEXT_PUBLIC_SITE_URL/);
    expect(() => sitemapEntries("ftp://example.com", "", PAGES)).toThrow(/NEXT_PUBLIC_SITE_URL/);
    expect(() => sitemapEntries("https://example.com/sub", "", PAGES)).toThrow(/NEXT_PUBLIC_BASE_PATH/);
  });
});

describe("sitemapPages", () => {
  it("lists the home and About pages, every guide and every vehicle profile once", () => {
    const catalog = getCatalog();
    const paths = sitemapPages(catalog).map((page) => page.path);

    expect(paths.slice(0, 2)).toEqual(["/", "/about/"]);
    expect(paths.filter((path) => path.startsWith("/baselines/"))).toHaveLength(6);
    expect(paths.filter((path) => path.startsWith("/vehicles/"))).toHaveLength(catalog.profiles.length);
    expect(new Set(paths).size).toBe(paths.length);
  });

  it("dates guides and profiles by when they were last reviewed", () => {
    const catalog = getCatalog();
    const first = catalog.profiles[0];
    if (first === undefined) throw new Error("catalog has no profiles");
    const page = sitemapPages(catalog).find((entry) => entry.path === `/vehicles/${first.profile.id}/`);

    expect(page?.lastModified).toBe(first.profile.lastReviewed);
  });
});
