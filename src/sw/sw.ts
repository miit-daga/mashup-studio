/// <reference lib="webworker" />
import { NetworkFirst, type PrecacheEntry, Serwist, StaleWhileRevalidate } from "serwist";
import { isBuildRequest } from "../boundary/sw-messages";
import { offlineFallback, storableOnly, withoutQuery } from "./plugins";
import {
  ASSETS_CACHE,
  isLegacyCache,
  OFFLINE_PAGES,
  PAGES_CACHE,
  PRECACHE_IGNORED_PARAMS,
  routeFor,
} from "./routes";

/**
 * The offline cache, built by Serwist and served at /serwist/sw.js with scope "/". The
 * precache (self.__SW_MANIFEST, from PRECACHE_GLOBS) holds the built scripts, styles, fonts
 * and icons; the pages in OFFLINE_PAGES are stored at install. Pages are network first,
 * assets stale while revalidate, everything else (other sites, the helper, analytics,
 * sample audio, anything but GET) is never touched: see routeFor.
 */

declare const self: ServiceWorkerGlobalScope & {
  readonly __SW_MANIFEST: (PrecacheEntry | string)[] | undefined;
};

const origin = self.location.origin;
const storedPage = (url: string): Promise<Response | undefined> =>
  caches.match(url, { cacheName: PAGES_CACHE });

const pages = new NetworkFirst({
  cacheName: PAGES_CACHE,
  plugins: [storableOnly, withoutQuery, offlineFallback(storedPage)],
});
const assets = new StaleWhileRevalidate({ cacheName: ASSETS_CACHE, plugins: [storableOnly] });

const serwist = new Serwist({
  precacheEntries: self.__SW_MANIFEST ?? [],
  precacheOptions: { ignoreURLParametersMatching: [...PRECACHE_IGNORED_PARAMS] },
  skipWaiting: true,
  clientsClaim: true,
  navigationPreload: true,
  runtimeCaching: [
    { matcher: ({ request }) => routeFor(request, origin) === "page", handler: pages },
    { matcher: ({ request }) => routeFor(request, origin) === "asset", handler: assets },
  ],
});

/** Install: store the studio and tool pages fresh from the network, bypassing the HTTP cache. */
async function storeOfflinePages(): Promise<void> {
  const cache = await caches.open(PAGES_CACHE);
  await cache.addAll(
    OFFLINE_PAGES.map((path) => new Request(new URL(path, origin), { cache: "reload" })),
  );
}

/** Activate: remove what the hand-written worker before Serwist stored. */
async function dropLegacyCaches(): Promise<void> {
  const names = await caches.keys();
  await Promise.all(names.filter(isLegacyCache).map((name) => caches.delete(name)));
}

/**
 * The deploy this worker came from (set at build time). Because it changes on every deploy,
 * the browser installs a fresh worker and re-stores the offline pages even when no script
 * changed. A page can ask for it: `navigator.serviceWorker.controller.postMessage("build")`.
 */
declare const BUILD_ID: string;
interface PageMessage {
  readonly data: Parameters<typeof isBuildRequest>[0];
  readonly source: ExtendableMessageEvent["source"];
}
self.addEventListener("message", (event: PageMessage) => {
  if (isBuildRequest(event.data)) event.source?.postMessage(BUILD_ID);
});

self.addEventListener("install", (event) => {
  event.waitUntil(storeOfflinePages());
});
self.addEventListener("activate", (event) => {
  event.waitUntil(dropLegacyCaches());
});
serwist.addEventListeners();
