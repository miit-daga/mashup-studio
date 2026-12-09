import type { MetadataRoute } from "next";
import { LAST_MODIFIED, LISTED_PAGES } from "@/content/listed-pages";
import { SITE_URL } from "@/content/page-data";

export default function sitemap(): MetadataRoute.Sitemap {
  return LISTED_PAGES.map((page) => ({
    url: `${SITE_URL}${page.path}`,
    lastModified: LAST_MODIFIED,
  }));
}
