import { matchesGlob } from "node:path";
import { describe, expect, it } from "vitest";
import {
  isLegacyCache,
  OFFLINE_PAGES,
  offlinePage,
  PRECACHE_GLOBS,
  PRECACHE_IGNORED_PARAMS,
  pageKey,
  routeFor,
  storable,
} from "./routes";

const ORIGIN = "https://mashup.miitdaga.in";
const get = (path: string, mode = "no-cors") => ({ method: "GET", mode, url: `${ORIGIN}${path}` });

describe("routeFor", () => {
  it.each([
    ["/", "navigate", "page"],
    ["/studio/?song=1", "navigate", "page"],
    ["/tools/bpm-finder/", "navigate", "page"],
    ["/_next/static/chunks/0rv3z29efv-iz.js", "no-cors", "asset"],
    ["/engine/worker.js?v=b48b090", "same-origin", "asset"],
    ["/_next/static/chunks/3--nq3wbh_-7d.css", "no-cors", "asset"],
    ["/_next/static/media/Geist-Variable.woff2", "cors", "asset"],
    ["/img/studio.jpg", "no-cors", "asset"],
    ["/manifest.webmanifest", "cors", "asset"],
    ["/tools/?_rsc=1x2y3", "cors", "pass"],
    ["/data/medley.json", "cors", "pass"],
    ["/_next/static/chunks/0rv3z29efv-iz.js.map", "cors", "pass"],
    ["/_vercel/insights/script.js", "no-cors", "pass"],
    ["/_vercel/speed-insights/vitals", "cors", "pass"],
    ["/audio/example.mp3", "no-cors", "pass"],
  ])("%s (%s) is handled as %s", (path, mode, route) => {
    expect(routeFor(get(path, mode), ORIGIN)).toBe(route);
  });

  it("never touches requests that change data", () => {
    expect(routeFor({ ...get("/studio/"), method: "POST" }, ORIGIN)).toBe("pass");
  });

  it.each([
    "http://127.0.0.1:8765/health",
    "https://fonts.example.com/font.woff2",
    "https://vercel.live/script.js",
  ])("never touches other sites such as %s", (url) => {
    expect(routeFor({ method: "GET", mode: "cors", url }, ORIGIN)).toBe("pass");
  });
});

describe("offlinePage", () => {
  it("falls back to the studio for studio URLs only", () => {
    expect(offlinePage(`${ORIGIN}/studio/index.html`)).toBe("/studio/");
    expect(offlinePage(`${ORIGIN}/studio`)).toBe("/studio/");
    expect(offlinePage(`${ORIGIN}/tools/unknown/`)).toBeNull();
  });
});

describe("stored pages", () => {
  it("are keyed without their query string", () => {
    expect(pageKey(`${ORIGIN}/studio/?utm_source=x#mix`)).toBe(`${ORIGIN}/studio/`);
  });

  it.each([
    [200, false, true],
    [200, true, false],
    [404, false, false],
    [500, false, false],
  ])("status %i, redirected %s: stored %s", (status, redirected, expected) => {
    expect(storable({ status, redirected })).toBe(expected);
  });

  it("include the studio and every tool, with the URLs' trailing slash", () => {
    expect(OFFLINE_PAGES).toContain("/studio/");
    expect(OFFLINE_PAGES.filter((path) => path.startsWith("/tools/"))).toHaveLength(5);
    expect(OFFLINE_PAGES.every((path) => path.endsWith("/"))).toBe(true);
  });
});

describe("precache", () => {
  const precached = (file: string): boolean =>
    PRECACHE_GLOBS.some((glob) => matchesGlob(file, glob));

  it.each([
    ".next/static/chunks/0rv3z29efv-iz.js",
    ".next/static/chunks/3--nq3wbh_-7d.css",
    ".next/static/media/Geist_Variable-s.p.0bcnvlsr4l6~z.woff2",
    "public/favicon.svg",
    "public/img/icon-192.png",
    "public/engine/worker.js",
  ])("stores %s", (file) => {
    expect(precached(file)).toBe(true);
  });

  it.each([
    "public/audio/example.mp3",
    "public/img/og-card.jpg",
    "public/install.sh",
    ".next/static/chunks/0rv3z29efv-iz.js.map",
    ".next/static/media/worker.2w1cfpt-mai3f.ts",
    "public/engine/worker.js.map",
  ])("never stores %s", (file) => {
    expect(precached(file)).toBe(false);
  });
});

describe("legacy caches", () => {
  it("are the hand-written worker's mashup-<version> caches only", () => {
    expect(isLegacyCache("mashup-3f2a9c")).toBe(true);
    expect(isLegacyCache("pages")).toBe(false);
    expect(isLegacyCache("serwist-precache-v2-https://mashup.miitdaga.in/")).toBe(false);
  });
});

describe("precache matching", () => {
  it("ignores the engine's build id and tracking parameters, nothing else", () => {
    const ignored = (name: string): boolean => PRECACHE_IGNORED_PARAMS.some((re) => re.test(name));
    expect(["v", "utm_source", "fbclid"].every(ignored)).toBe(true);
    expect(["song", "view", "mix"].some(ignored)).toBe(false);
  });
});
