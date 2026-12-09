import type { SerwistPlugin } from "serwist";
import { offlinePage, pageKey, storable } from "./routes";

/** Stores only complete, direct answers (no redirects, no error pages). */
export const storableOnly: SerwistPlugin = {
  cacheWillUpdate: ({ response }) => Promise.resolve(storable(response) ? response : null),
};

/** Pages are stored and looked up without their query string. */
export const withoutQuery: SerwistPlugin = {
  cacheKeyWillBeUsed: ({ request }) => Promise.resolve(pageKey(request.url)),
};

/** Reads a stored page by its full URL; `undefined` when it was never stored. */
export type StoredPage = (url: string) => Promise<Response | undefined>;

/**
 * Offline and the page was never stored: studio URLs fall back to the stored studio, every
 * other page fails as it would without the cache.
 */
export function offlineFallback(stored: StoredPage): SerwistPlugin {
  return {
    handlerDidError: async ({ request }) => {
      const fallback = offlinePage(request.url);
      if (fallback === null) return undefined;
      return stored(new URL(fallback, request.url).href);
    },
  };
}
