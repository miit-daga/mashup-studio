import { describe, expect, it } from "vitest";
import { LISTED_PAGES } from "@/content/listed-pages";
import { metadataFor, SITE_URL } from "@/content/page-data";
import manifest from "./manifest";
import robots from "./robots";
import sitemap from "./sitemap";

const OLD_SITEMAP = [
  "/",
  "/studio/",
  "/tools/",
  "/tools/bpm-finder/",
  "/tools/key-finder/",
  "/tools/audio-cutter/",
  "/tools/join-songs/",
  "/helper/",
  "/privacy/",
  "/terms/",
];

describe("sitemap", () => {
  it("lists every page at its trailing-slash URL, the reading pages at their new paths", () => {
    expect(sitemap().map((entry) => entry.url)).toEqual(OLD_SITEMAP.map((p) => `${SITE_URL}${p}`));
  });
});

describe("robots.txt", () => {
  it("allows everything and points to the sitemap", () => {
    expect(robots()).toEqual({
      rules: { userAgent: "*", allow: "/" },
      sitemap: "https://mashup.miitdaga.in/sitemap.xml",
    });
  });
});

describe("manifest", () => {
  it("keeps the installed app's id, colours and shortcuts to the studio and the tools", () => {
    const app = manifest();
    expect(app.id).toBe("/studio/");
    expect(app.start_url).toBe("/studio/");
    expect(app.theme_color).toBe("#131209");
    expect(app.background_color).toBe("#131209");
    expect(app.display).toBe("standalone");
    expect(app.shortcuts?.map((s) => s.url)).toEqual(["/studio/", "/tools/"]);
    expect(app.icons?.map((i) => i.sizes)).toEqual(["192x192", "512x512", "any"]);
  });
});

describe("page metadata", () => {
  it.each(LISTED_PAGES.map((page) => [page.path, page] as const))(
    "%s has a canonical URL, a sharing card and the shared image",
    (path, page) => {
      const meta = metadataFor(page);
      expect(meta.alternates?.canonical).toBe(path);
      expect(meta.openGraph).toMatchObject({
        url: path,
        title: page.title,
        siteName: "Mashup Studio",
      });
      expect(meta.twitter).toMatchObject({
        card: "summary_large_image",
        images: ["/img/og-card.jpg"],
      });
      expect(page.description.length).toBeGreaterThan(50);
      expect(page.title).toMatch(/Mashup Studio/);
    },
  );

  it("carries the landing page's WebApplication and FAQPage data", () => {
    const home = LISTED_PAGES[0];
    expect(home?.jsonLd).toEqual([
      expect.objectContaining({ "@type": "WebApplication", url: "https://mashup.miitdaga.in/" }),
      expect.objectContaining({ "@type": "FAQPage" }),
    ]);
  });

  it("never points structured data at the old .html pages", () => {
    expect(JSON.stringify(LISTED_PAGES)).not.toMatch(/\.html/);
  });
});
