import type { MetadataRoute } from "next";
import type { Catalog } from "./catalog";
import { ABOUT_HREF, baselineHref, vehicleHref } from "./routes";

/**
 * The static sitemap (src/app/sitemap.ts). A sitemap needs absolute URLs, and a static export does
 * not know where it will be hosted, so the origin comes from NEXT_PUBLIC_SITE_URL at build time.
 * Unset, the sitemap is valid but empty rather than guessing a host.
 */

export interface SitemapPage {
  readonly path: string;
  /** YYYY-MM-DD the page's content was last reviewed. */
  readonly lastModified?: string;
}

function siteRoot(siteUrl: string, basePath: string): string {
  let url: URL;
  try {
    url = new URL(siteUrl);
  } catch {
    throw new Error(`NEXT_PUBLIC_SITE_URL is not a URL: "${siteUrl}" (expected an origin such as https://example.com)`);
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    throw new Error(`NEXT_PUBLIC_SITE_URL must use http or https: "${siteUrl}"`);
  }
  if (url.pathname !== "/" || url.search !== "" || url.hash !== "") {
    throw new Error(`NEXT_PUBLIC_SITE_URL must be an origin only: "${siteUrl}" (set a sub-path with NEXT_PUBLIC_BASE_PATH)`);
  }
  return `${url.origin}${basePath}`;
}

export function sitemapEntries(siteUrl: string | undefined, basePath: string, pages: readonly SitemapPage[]): MetadataRoute.Sitemap {
  if (siteUrl === undefined || siteUrl.trim() === "") return [];
  const root = siteRoot(siteUrl.trim(), basePath);
  return pages.map(({ path, lastModified }) => ({ url: `${root}${path}`, ...(lastModified === undefined ? {} : { lastModified }) }));
}

/** Every exported page a visitor can land on: home, About, the six guides and every profile. */
export function sitemapPages(catalog: Pick<Catalog, "baselines" | "profiles">): SitemapPage[] {
  return [
    { path: "/" },
    { path: ABOUT_HREF },
    ...catalog.baselines.map(({ baseline }) => ({ path: baselineHref(baseline.id), lastModified: baseline.lastReviewed })),
    ...catalog.profiles.map(({ profile }) => ({ path: vehicleHref(profile.id), lastModified: profile.lastReviewed })),
  ];
}
