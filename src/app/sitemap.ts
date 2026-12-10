import type { MetadataRoute } from "next";
import { getCatalog } from "@/lib/catalog";
import { BASE_PATH } from "@/lib/routes";
import { sitemapEntries, sitemapPages } from "@/lib/sitemap";

/** Written once at build time to out/sitemap.xml (static export: no runtime route). */
export const dynamic = "force-static";

export default function sitemap(): MetadataRoute.Sitemap {
  return sitemapEntries(process.env.NEXT_PUBLIC_SITE_URL, BASE_PATH, sitemapPages(getCatalog()));
}
