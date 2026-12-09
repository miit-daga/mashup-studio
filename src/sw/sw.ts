import { forward } from "../boundary/http";
import { assetResponse, dropOldCaches, pageResponse, precache, type Store } from "./cache";
import { cacheName, routeFor } from "./routes";

/**
 * The offline cache, served as /sw.js. The build sets SW_VERSION to a hash of the site's
 * files, so every deploy installs a fresh copy and removes the old one.
 */

declare const self: ServiceWorkerGlobalScope;
declare const SW_VERSION: string;

const store: Store = {
  caches: self.caches,
  name: cacheName(SW_VERSION),
  origin: self.location.origin,
  fetch: forward,
};

self.addEventListener("install", (event) => {
  event.waitUntil(precache(store).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(dropOldCaches(store).then(() => self.clients.claim()));
});

self.addEventListener("fetch", (event) => {
  const route = routeFor(event.request, store.origin);
  if (route === "pass") return;
  const keepAlive = (work: Promise<void>): void => {
    event.waitUntil(work);
  };
  const strategy = route === "page" ? pageResponse : assetResponse;
  event.respondWith(strategy(event.request, store, keepAlive));
});
