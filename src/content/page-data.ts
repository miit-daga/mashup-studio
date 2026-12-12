import type { Metadata } from "next";

export const SITE_URL = "https://mashup.miitdaga.in";
export const SITE_NAME = "Mashup Studio";

/** A page's search and sharing data. `path` keeps the trailing slash every URL on the site has. */
export interface PageData {
  readonly path: string;
  readonly title: string;
  readonly description: string;
  readonly jsonLd: readonly object[];
}

/** The link preview image every page uses (public/img/og-card.jpg). */
const OG_IMAGE = {
  url: "/img/og-card.jpg",
  width: 1200,
  height: 630,
  alt: "Mashup Studio, a free song medley maker: the studio with a finished medley, an example mix, the BPM and key finder and the audio cutter.",
} as const;

/**
 * The page's title, description, canonical URL, Open Graph and Twitter card, the same set every
 * page had before. Relative URLs resolve against `metadataBase` in the root layout.
 */
export function metadataFor(page: PageData): Metadata {
  const { path, title, description } = page;
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: path },
    robots: { index: true, follow: true, "max-image-preview": "large" },
    openGraph: {
      type: "website",
      siteName: SITE_NAME,
      url: path,
      title,
      description,
      images: [OG_IMAGE],
      locale: "en_US",
    },
    twitter: { card: "summary_large_image", title, description, images: [OG_IMAGE.url] },
  };
}
