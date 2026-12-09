import { isOldCache, offlinePage, PRECACHE } from "./routes";

/** The service worker's caching strategies, written against the parts of the Cache API they use. */

export interface CacheBox {
  match: (key: string, options?: CacheQueryOptions) => Promise<Response | undefined>;
  put: (key: string, response: Response) => Promise<void>;
  addAll: (requests: Request[]) => Promise<void>;
}

export interface CacheShelf {
  open: (name: string) => Promise<CacheBox>;
  keys: () => Promise<string[]>;
  delete: (name: string) => Promise<boolean>;
}

export interface Store {
  readonly caches: CacheShelf;
  /** This version's cache. */
  readonly name: string;
  /** The site's origin, which the precached paths are resolved against. */
  readonly origin: string;
  readonly fetch: (request: Request) => Promise<Response>;
}

/** Keeps the worker alive until background work (a cache refresh) has finished. */
export type KeepAlive = (work: Promise<void>) => void;

/** Only complete, direct answers are stored: a redirect or an error page must not replay offline. */
const storable = (response: Response): boolean => response.status === 200 && !response.redirected;

/** Pages are stored without their query string, so tracking parameters don't fill the cache. */
function pageKey(url: string): string {
  const parsed = new URL(url);
  return `${parsed.origin}${parsed.pathname}`;
}

/** Install: store the studio and tool pages fresh from the network, bypassing the HTTP cache. */
export async function precache(store: Store): Promise<void> {
  const cache = await store.caches.open(store.name);
  await cache.addAll(
    PRECACHE.map((path) => new Request(new URL(path, store.origin), { cache: "reload" })),
  );
}

/** Activate: remove what earlier versions stored. */
export async function dropOldCaches(store: Store): Promise<void> {
  const names = await store.caches.keys();
  await Promise.all(
    names.filter((name) => isOldCache(name, store.name)).map((name) => store.caches.delete(name)),
  );
}

/** Network first, so pages are always current online; the stored copy when offline. */
export async function pageResponse(
  request: Request,
  store: Store,
  keepAlive: KeepAlive,
): Promise<Response> {
  const cache = await store.caches.open(store.name);
  try {
    const response = await store.fetch(request);
    if (storable(response)) keepAlive(cache.put(pageKey(request.url), response.clone()));
    return response;
  } catch (error: unknown) {
    const fallback = offlinePage(request.url);
    const stored =
      (await cache.match(pageKey(request.url), { ignoreSearch: true })) ??
      (fallback === null ? undefined : await cache.match(new URL(fallback, request.url).href));
    if (stored === undefined) throw error;
    return stored;
  }
}

/** Stale while revalidate: answer from the cache at once and refresh it in the background. */
export async function assetResponse(
  request: Request,
  store: Store,
  keepAlive: KeepAlive,
): Promise<Response> {
  const cache = await store.caches.open(store.name);
  const stored = await cache.match(request.url);
  const refresh = store.fetch(request).then(async (response) => {
    if (storable(response)) await cache.put(request.url, response.clone());
    return response;
  });
  if (stored === undefined) return refresh;
  // Offline, the refresh fails and the stored copy simply stays.
  keepAlive(
    refresh.then(
      () => undefined,
      () => undefined,
    ),
  );
  return stored;
}
