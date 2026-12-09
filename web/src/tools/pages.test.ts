import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import * as z from "zod";

/**
 * The tool pages are plain HTML found through search: these checks keep their search
 * metadata, structured data, shared chrome and copy rules in line with the rest of the site.
 */

const SITE = "https://mashup.miitdaga.in";
const PAGES = [
  ["/tools/", "static/tools/index.html"],
  ["/tools/bpm-finder/", "static/tools/bpm-finder/index.html"],
  ["/tools/key-finder/", "static/tools/key-finder/index.html"],
  ["/tools/audio-cutter/", "static/tools/audio-cutter/index.html"],
  ["/tools/join-songs/", "static/tools/join-songs/index.html"],
] as const;

const read = (path: string): string => readFileSync(path, "utf8");
const plain = (html: string): string =>
  html
    .split("<")
    .map((part) => part.slice(part.indexOf(">") + 1))
    .join("")
    .replaceAll("&nbsp;", " ")
    .replaceAll(/\s+/g, " ")
    .trim();
const all = (html: string, pattern: RegExp): string[] =>
  [...html.matchAll(pattern)].map((match) => plain(match[1] ?? ""));
const meta = (html: string, pattern: RegExp): string => pattern.exec(html)?.[1] ?? "";

const faqSchema = z.object({
  mainEntity: z.array(
    z.object({ name: z.string(), acceptedAnswer: z.object({ text: z.string() }) }),
  ),
});
const appSchema = z.object({
  "@type": z.string(),
  url: z.string(),
  isAccessibleForFree: z.boolean(),
});

function structured(html: string) {
  const blocks = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
  const json = blocks.map((block) => block[1] ?? "");
  return {
    app: appSchema.safeParse(JSON.parse(json[0] ?? "{}")).data,
    faq: faqSchema.parse(JSON.parse(json.at(-1) ?? "{}")),
  };
}

/** The visible questions and answers of a page's question list. */
function visibleFaq(html: string, list: string) {
  const section = new RegExp(`<dl class="${list}">([\\s\\S]*?)</dl>`).exec(html)?.[1] ?? "";
  return {
    questions: all(section, /<dt[^>]*>([\s\S]*?)<\/dt>/g),
    answers: all(section, /<dd[^>]*>([\s\S]*?)<\/dd>/g),
  };
}

describe.each(PAGES)("%s", (path, file) => {
  const html = read(file);
  const url = `${SITE}${path}`;

  it("has a full search and sharing head", () => {
    expect(meta(html, /<link rel="canonical" href="([^"]+)">/)).toBe(url);
    expect(meta(html, /<meta property="og:url" content="([^"]+)">/)).toBe(url);
    expect(meta(html, /<meta property="og:image" content="([^"]+)">/)).toBe(`${SITE}/img/og.png`);
    expect(meta(html, /<meta name="twitter:image" content="([^"]+)">/)).toBe(`${SITE}/img/og.png`);
    expect(meta(html, /<title>([^<]+)<\/title>/)).toMatch(/Mashup Studio$/);
    expect(meta(html, /<meta name="description" content="([^"]+)">/).length).toBeGreaterThan(80);
  });

  it("describes itself as a free web application with real questions", () => {
    const { app, faq } = structured(html);
    expect(app).toMatchObject({ "@type": "WebApplication", url, isAccessibleForFree: true });
    const visible = visibleFaq(html, "faq-list");
    expect(faq.mainEntity.map((q) => q.name)).toEqual(visible.questions);
    expect(faq.mainEntity.map((q) => q.acceptedAnswer.text)).toEqual(visible.answers);
    expect(visible.questions.length).toBeGreaterThanOrEqual(3);
  });

  it("shares the site's footer, analytics and page script", () => {
    expect(html).toContain('<a class="body-6" href="/tools/">Tools</a>');
    expect(html).toContain(
      '© 2026 <a href="https://miitdaga.in">Miit Daga</a>. All rights reserved.',
    );
    expect(html).toContain('<script defer src="/_vercel/insights/script.js"></script>');
    expect(html).toContain('<script defer src="/_vercel/speed-insights/script.js"></script>');
    expect(html).toContain('<script type="module" src="/tools/js/tools.js"></script>');
    expect(html).toContain('href="/studio/"');
  });

  it("keeps to the copy rules", () => {
    const text = plain(/<body[^>]*>([\s\S]*)<\/body>/.exec(html)?.[1] ?? "");
    expect(text).not.toMatch(/[—!]|\bMac\b/);
  });

  it("is listed in the sitemap", () => {
    expect(read("static/sitemap.xml")).toContain(`<loc>${url}</loc>`);
  });
});

describe("landing page", () => {
  const html = read("static/index.html");

  it("keeps its question list and structured data in step", () => {
    const visible = visibleFaq(html, "faq");
    const { faq } = structured(html);
    expect(faq.mainEntity.map((q) => q.name)).toEqual(visible.questions);
    expect(faq.mainEntity.map((q) => q.acceptedAnswer.text)).toEqual(visible.answers);
  });

  it("links to the tools from the nav, the menu and the footer", () => {
    expect(html).toContain('<li><a class="title-4" href="/tools/">Tools</a></li>');
    expect(html).toContain('<a class="heading-5 menu-link" href="/tools/">Tools</a>');
    expect(html).toContain('<a class="body-6" href="/tools/">Tools</a>');
  });
});

describe("manifest", () => {
  it("has an id and shortcuts to the studio and the tools", () => {
    const manifest = z
      .object({ id: z.string(), shortcuts: z.array(z.object({ url: z.string() })) })
      .parse(JSON.parse(read("static/site.webmanifest")));
    expect(manifest.id).toBe("/studio/");
    expect(manifest.shortcuts.map((s) => s.url)).toEqual(["/studio/", "/tools/"]);
  });
});
