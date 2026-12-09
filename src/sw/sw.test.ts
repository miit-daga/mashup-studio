import { beforeAll, describe, expect, it, vi } from "vitest";
import { OFFLINE_PAGES } from "./routes";

/** What sw.ts hands to Serwist, captured by the stand-in below. */
interface Captured {
  precacheEntries: readonly object[];
  runtimeCaching: { matcher: (options: { request: object }) => boolean; handler: object }[];
  skipWaiting: boolean;
  clientsClaim: boolean;
}

const serwist = vi.hoisted(() => {
  const state: { options: Captured | undefined; addEventListeners: () => void } = {
    options: undefined,
    addEventListeners: vi.fn(),
  };
  return state;
});

vi.mock("serwist", () => ({
  Serwist: class {
    constructor(options: Captured) {
      serwist.options = options;
    }
    addEventListeners = serwist.addEventListeners;
  },
  NetworkFirst: class {
    readonly kind = "network-first";
    constructor(readonly options: object) {}
  },
  StaleWhileRevalidate: class {
    readonly kind = "stale-while-revalidate";
    constructor(readonly options: object) {}
  },
}));

const ORIGIN = "https://mashup.miitdaga.in";
const listeners = new Map<string, (event: object) => void>();
const added: Request[][] = [];
const deleted: string[] = [];

vi.stubGlobal("BUILD_ID", "build-123");
vi.stubGlobal("self", {
  location: { origin: ORIGIN },
  __SW_MANIFEST: [{ url: "/_next/static/chunks/a.js", revision: null }],
  addEventListener: (type: string, listener: (event: object) => void) => {
    listeners.set(type, listener);
  },
});
vi.stubGlobal("caches", {
  open: () =>
    Promise.resolve({
      addAll: (requests: Request[]) => {
        added.push(requests);
        return Promise.resolve();
      },
    }),
  keys: () => Promise.resolve(["mashup-3f2a9c", "pages", "serwist-precache-v2"]),
  delete: (name: string) => {
    deleted.push(name);
    return Promise.resolve(true);
  },
  match: () => Promise.resolve(undefined),
});

/** Fires a lifecycle event and waits for the work the worker asked the browser to wait for. */
async function fire(type: string, extra: object = {}): Promise<void> {
  const work: Promise<void>[] = [];
  listeners.get(type)?.({ ...extra, waitUntil: (promise: Promise<void>) => work.push(promise) });
  await Promise.all(work);
}

const matching = (request: object) =>
  (serwist.options?.runtimeCaching ?? [])
    .filter((route) => route.matcher({ request }))
    .map((route) => route.handler);

beforeAll(async () => {
  await import("./sw");
});

describe("service worker", () => {
  it("precaches the build's manifest and takes over at once", () => {
    expect(serwist.options?.precacheEntries).toEqual([
      { url: "/_next/static/chunks/a.js", revision: null },
    ]);
    expect(serwist.options?.skipWaiting).toBe(true);
    expect(serwist.options?.clientsClaim).toBe(true);
    expect(serwist.addEventListeners).toHaveBeenCalledOnce();
  });

  it("sends pages network first and scripts stale while revalidate", () => {
    const page = { method: "GET", mode: "navigate", url: `${ORIGIN}/studio/` };
    const script = { method: "GET", mode: "no-cors", url: `${ORIGIN}/_next/static/chunks/a.js` };
    expect(matching(page)).toEqual([expect.objectContaining({ kind: "network-first" })]);
    expect(matching(script)).toEqual([expect.objectContaining({ kind: "stale-while-revalidate" })]);
  });

  it.each([
    { method: "POST", mode: "cors", url: `${ORIGIN}/studio/` },
    { method: "GET", mode: "cors", url: "http://127.0.0.1:8765/health" },
    { method: "GET", mode: "no-cors", url: `${ORIGIN}/audio/example.mp3` },
    { method: "GET", mode: "no-cors", url: `${ORIGIN}/_vercel/insights/script.js` },
  ])("leaves $method $url to the network", (request) => {
    expect(matching(request)).toEqual([]);
  });

  it("stores the studio and tool pages at install", async () => {
    await fire("install");
    expect(added.at(-1)?.map((request) => new URL(request.url).pathname)).toEqual([
      ...OFFLINE_PAGES,
    ]);
    expect(added.at(-1)?.[0]?.cache).toBe("reload");
  });

  it("removes the old hand-written worker's caches when it takes over", async () => {
    await fire("activate");
    expect(deleted).toEqual(["mashup-3f2a9c"]);
  });

  it("tells a page which deploy it came from", () => {
    const postMessage = vi.fn();
    listeners.get("message")?.({ data: "build", source: { postMessage } });
    listeners.get("message")?.({ data: "other", source: { postMessage } });
    expect(postMessage).toHaveBeenCalledExactlyOnceWith("build-123");
  });
});
