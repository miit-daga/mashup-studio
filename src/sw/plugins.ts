import type { SerwistPlugin } from "serwist";
import { offlinePage, pageKey, storable } from "./routes";

/** Stores only complete, direct answers (no redirects, no error pages). */
export const storableOnly = {
  cacheWillUpdate: ({ response }: { readonly response: Response }) =>
    Promise.resolve(storable(response) ? response : null),
} satisfies SerwistPlugin;

/** Pages are stored and looked up without their query string. */
export const withoutQuery = {
  cacheKeyWillBeUsed: ({ request }: { readonly request: Request }) =>
    Promise.resolve(pageKey(request.url)),
} satisfies SerwistPlugin;

/** Reads a stored page by its full URL; `undefined` when it was never stored. */
export type StoredPage = (url: string) => Promise<Response | undefined>;

/**
 * Offline and the page was never stored: studio URLs fall back to the stored studio, every
 * other page fails as it would without the cache.
 */
export function offlineFallback(stored: StoredPage) {
  return {
    handlerDidError: async ({ request }: { readonly request: Request }) => {
      const fallback = offlinePage(request.url);
      if (fallback === null) return undefined;
      return stored(new URL(fallback, request.url).href);
    },
  } satisfies SerwistPlugin;
}
