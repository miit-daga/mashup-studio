/** Which requests the offline cache handles, and how. Pure, so it is tested without a browser. */

/** "page": network first, cached copy offline. "asset": cached copy first, refreshed behind. */
export type Route = "page" | "asset" | "pass";

export interface RouteRequest {
  readonly method: string;
  readonly mode: string;
  readonly url: string;
}

/** Stored at install so the studio and the tools open without a connection. */
export const PRECACHE: readonly string[] = [
  "/studio/",
  "/studio/base.css",
  "/studio/parts.css",
  "/studio/panels.css",
  "/studio/js/main.js",
  "/studio/js/worker.js",
  "/tools/",
  "/tools/bpm-finder/",
  "/tools/key-finder/",
  "/tools/audio-cutter/",
  "/tools/join-songs/",
  "/tools/js/tools.js",
  "/css/base.css",
  "/css/chrome.css",
  "/css/tools.css",
  "/fonts/Geist-Variable.woff2",
  "/fonts/GeistMono-Variable.woff2",
  "/favicon.svg",
  "/img/icon-192.png",
  "/img/icon-512.png",
  "/img/apple-touch-icon.png",
  "/site.webmanifest",
];

const CACHE_PREFIX = "mashup-";
const ASSET = /\.(?:js|css|woff2|png|jpe?g|svg|webp|ico|webmanifest)$/;
/** Analytics must always reach the network; sample audio is large and served with range requests. */
const NEVER = ["/_vercel/", "/audio/"];

export const cacheName = (version: string): string => `${CACHE_PREFIX}${version}`;

/** Caches this worker made in an earlier version; deleted when a new version takes over. */
export const isOldCache = (name: string, current: string): boolean =>
  name.startsWith(CACHE_PREFIX) && name !== current;

export function routeFor(request: RouteRequest, origin: string): Route {
  if (request.method !== "GET") return "pass";
  const url = new URL(request.url);
  if (url.origin !== origin) return "pass";
  if (NEVER.some((prefix) => url.pathname.startsWith(prefix))) return "pass";
  if (request.mode === "navigate") return "page";
  return ASSET.test(url.pathname) ? "asset" : "pass";
}

/** Page to show offline when the requested one was never stored: the studio for studio URLs. */
export function offlinePage(url: string): string | null {
  return new URL(url).pathname.startsWith("/studio") ? "/studio/" : null;
}
