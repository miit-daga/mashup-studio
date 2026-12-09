import type { CacheBox, CacheShelf } from "../cache";

/** In-memory Cache API keyed by URL, enough for the service worker's strategies. */
export class MemoryCache implements CacheBox {
  readonly entries = new Map<string, Response>();
  readonly added: string[] = [];

  match(key: string, options?: CacheQueryOptions): Promise<Response | undefined> {
    const wanted = options?.ignoreSearch === true ? key.split("?")[0] : key;
    return Promise.resolve(this.entries.get(wanted ?? key)?.clone());
  }

  put(key: string, response: Response): Promise<void> {
    this.entries.set(key, response);
    return Promise.resolve();
  }

  addAll(requests: Request[]): Promise<void> {
    for (const request of requests) {
      this.added.push(`${request.url} ${request.cache}`);
      this.entries.set(request.url, new Response(`stored ${request.url}`));
    }
    return Promise.resolve();
  }
}

export class MemoryCaches implements CacheShelf {
  readonly shelves = new Map<string, MemoryCache>();

  open(name: string): Promise<MemoryCache> {
    const shelf = this.shelves.get(name) ?? new MemoryCache();
    this.shelves.set(name, shelf);
    return Promise.resolve(shelf);
  }

  keys(): Promise<string[]> {
    return Promise.resolve([...this.shelves.keys()]);
  }

  delete(name: string): Promise<boolean> {
    return Promise.resolve(this.shelves.delete(name));
  }
}
