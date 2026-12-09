import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { cacheName, isOldCache, offlinePage, PRECACHE, routeFor } from "./routes";

const ORIGIN = "https://mashup.miitdaga.in";
const get = (path: string, mode = "no-cors") => ({ method: "GET", mode, url: `${ORIGIN}${path}` });

describe("routeFor", () => {
  it.each([
    ["/", "navigate", "page"],
    ["/studio/?song=1", "navigate", "page"],
    ["/tools/bpm-finder/", "navigate", "page"],
    ["/studio/js/main.js", "no-cors", "asset"],
    ["/studio/js/worker.js", "same-origin", "asset"],
    ["/css/base.css", "no-cors", "asset"],
    ["/fonts/Geist-Variable.woff2", "cors", "asset"],
    ["/img/studio.jpg", "no-cors", "asset"],
    ["/site.webmanifest", "cors", "asset"],
    ["/data/medley.json", "cors", "pass"],
    ["/studio/js/main.js.map", "cors", "pass"],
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

describe("cache names", () => {
  it("are versioned and only this worker's older caches count as old", () => {
    expect(cacheName("abc")).toBe("mashup-abc");
    expect(isOldCache("mashup-old", "mashup-abc")).toBe(true);
    expect(isOldCache("mashup-abc", "mashup-abc")).toBe(false);
    expect(isOldCache("someone-else", "mashup-abc")).toBe(false);
  });
});

describe("PRECACHE", () => {
  const built = readFileSync("web/scripts/build.mjs", "utf8");
  const fileFor = (path: string): string =>
    path.endsWith("/") ? `static${path}index.html` : `static${path}`;

  it.each(PRECACHE.filter((path) => !path.endsWith(".js")))("%s exists in the site", (path) => {
    expect(existsSync(fileFor(path))).toBe(true);
  });

  it.each(PRECACHE.filter((path) => path.endsWith(".js")))("%s is a build output", (path) => {
    expect(built).toContain(`"static${path}"`);
  });

  it.each(["studio/index.html", "tools/bpm-finder/index.html"])(
    "holds every local script and stylesheet static/%s loads",
    (page) => {
      const html = readFileSync(`static/${page}`, "utf8");
      const local = [...html.matchAll(/(?:href|src)="([^"]*)"/g)]
        .map((match) => new URL(match[1] ?? "", `${ORIGIN}/${page}`))
        .filter((url) => url.origin === ORIGIN && !url.pathname.startsWith("/_vercel/"))
        .map((url) => url.pathname)
        .filter((path) => path.endsWith(".css") || path.endsWith(".js"));
      expect(local.length).toBeGreaterThan(2);
      expect(PRECACHE).toEqual(expect.arrayContaining(local));
    },
  );
});
