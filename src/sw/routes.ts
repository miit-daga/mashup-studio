/**
 * Which requests the offline cache handles, and how. Pure, so it is tested without a browser;
 * src/sw/sw.ts hands these rules to Serwist.
 */

/** "page": network first, cached copy offline. "asset": cached copy first, refreshed behind. */
export type Route = "page" | "asset" | "pass";

export interface RouteRequest {
  readonly method: string;
  readonly mode: string;
  readonly url: string;
}

/** Where the service worker is served (src/app/serwist/[path]/route.ts); its scope is "/". */
export const SW_URL = "/serwist/sw.js";

/** Pages stored at install, so the studio and the tools open without a connection. */
export const OFFLINE_PAGES: readonly string[] = [
  "/studio/",
  "/tools/",
  "/tools/bpm-finder/",
  "/tools/key-finder/",
  "/tools/audio-cutter/",
  "/tools/join-songs/",
];

/**
 * Files stored at install, as globs from the project root (Serwist's precache manifest): the
 * built scripts, styles and fonts every page loads (the audio engine worker among them) and the
 * app icons. Sample audio is never stored: it is large and served with range requests.
 */
export const PRECACHE_GLOBS: readonly string[] = [
  ".next/static/**/*.{js,css,woff2}",
  "public/favicon.svg",
  "public/img/icon-*.png",
  "public/img/apple-touch-icon.png",
];

/**
 * Turbopack's worker bootstrap reads its settings from the `#params=` part of its own URL. A
 * response from a service worker carries no fragment, so a cached bootstrap starts the audio
 * engine without its settings and it stops ("Missing worker bootstrap config"). The bootstrap is
 * therefore never stored or served here; the browser's HTTP cache still keeps it (the file is
 * immutable), so the engine also starts offline.
 */
const WORKER_BOOTSTRAP = /^\/_next\/static\/chunks\/turbopack-worker-[^/]+\.js$/;
export const PRECACHE_IGNORES: readonly string[] = [".next/static/chunks/turbopack-worker-*.js"];

export const PAGES_CACHE = "pages";
export const ASSETS_CACHE = "assets";
/** The hand-written worker before Serwist kept everything in caches named "mashup-<version>". */
const LEGACY_PREFIX = "mashup-";

const ASSET = /\.(?:js|css|woff2|png|jpe?g|svg|webp|ico|webmanifest)$/;
/** Analytics must always reach the network; sample audio is large and served with range requests. */
const NEVER = ["/_vercel/", "/audio/"];

/** Caches the old hand-written worker left behind; deleted when this one takes over. */
export const isLegacyCache = (name: string): boolean => name.startsWith(LEGACY_PREFIX);

export function routeFor(request: RouteRequest, origin: string): Route {
  if (request.method !== "GET") return "pass";
  const url = new URL(request.url);
  if (url.origin !== origin) return "pass";
  if (NEVER.some((prefix) => url.pathname.startsWith(prefix))) return "pass";
  if (WORKER_BOOTSTRAP.test(url.pathname)) return "pass";
  if (request.mode === "navigate") return "page";
  return ASSET.test(url.pathname) ? "asset" : "pass";
}

/** Pages are stored without their query string, so tracking parameters don't fill the cache. */
export function pageKey(url: string): string {
  const parsed = new URL(url);
  return `${parsed.origin}${parsed.pathname}`;
}

/** Page to show offline when the requested one was never stored: the studio for studio URLs. */
export function offlinePage(url: string): string | null {
  return new URL(url).pathname.startsWith("/studio") ? "/studio/" : null;
}

/** Only complete, direct answers are stored: a redirect or an error page must not replay offline. */
export const storable = (response: Pick<Response, "status" | "redirected">): boolean =>
  response.status === 200 && !response.redirected;
