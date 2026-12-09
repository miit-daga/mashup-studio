import { describe, expect, it, vi } from "vitest";
import { assetResponse, dropOldCaches, pageResponse, precache, type Store } from "./cache";
import { PRECACHE } from "./routes";
import { MemoryCaches } from "./test-support/caches";

const ORIGIN = "https://mashup.example";
const url = (path: string): string => `${ORIGIN}${path}`;

function setup(answer: (request: Request) => Promise<Response>) {
  const caches = new MemoryCaches();
  const fetch = vi.fn(answer);
  const store: Store = { caches, name: "mashup-v2", origin: ORIGIN, fetch };
  const background: Promise<void>[] = [];
  const keepAlive = (work: Promise<void>): void => {
    background.push(work);
  };
  const settled = () => Promise.all(background);
  return { caches, fetch, store, keepAlive, settled };
}

const online = (body: string) => () => Promise.resolve(new Response(body));
const offline = () => Promise.reject(new TypeError("Failed to fetch"));
const text = async (response: Promise<Response>): Promise<string> => (await response).text();

describe("precache and cleanup", () => {
  it("stores every shell file fresh from the network", async () => {
    const { caches, store } = setup(offline);
    await precache(store);
    const shelf = await caches.open("mashup-v2");
    expect(shelf.added).toEqual(PRECACHE.map((path) => `${url(path)} reload`));
  });

  it("deletes caches from earlier versions and keeps others", async () => {
    const { caches, store } = setup(offline);
    await Promise.all(["mashup-v1", "mashup-v2", "other"].map((name) => caches.open(name)));
    await dropOldCaches(store);
    expect(await caches.keys()).toEqual(["mashup-v2", "other"]);
  });
});

describe("pageResponse", () => {
  const page = (path: string) => new Request(url(path));

  it("serves the network copy and stores it without the query string", async () => {
    const { caches, store, keepAlive, settled } = setup(online("fresh"));
    await expect(text(pageResponse(page("/tools/?ref=x"), store, keepAlive))).resolves.toBe(
      "fresh",
    );
    await settled();
    const shelf = await caches.open("mashup-v2");
    await expect(
      text(Promise.resolve(shelf.entries.get(url("/tools/")) ?? Response.error())),
    ).resolves.toBe("fresh");
  });

  it("does not store error pages", async () => {
    const { caches, store, keepAlive } = setup(() =>
      Promise.resolve(new Response("gone", { status: 404 })),
    );
    const response = await pageResponse(page("/missing/"), store, keepAlive);
    expect(response.status).toBe(404);
    expect((await caches.open("mashup-v2")).entries.size).toBe(0);
  });

  it("serves the stored copy offline, whatever the query string", async () => {
    const { caches, store, keepAlive } = setup(offline);
    await (await caches.open("mashup-v2")).put(url("/tools/"), new Response("stored tools"));
    await expect(text(pageResponse(page("/tools/?ref=x"), store, keepAlive))).resolves.toBe(
      "stored tools",
    );
  });

  it("opens the stored studio for any studio URL offline", async () => {
    const { caches, store, keepAlive } = setup(offline);
    await (await caches.open("mashup-v2")).put(url("/studio/"), new Response("studio"));
    await expect(text(pageResponse(page("/studio/index.html"), store, keepAlive))).resolves.toBe(
      "studio",
    );
  });

  it("fails like the network when nothing is stored", async () => {
    const { store, keepAlive } = setup(offline);
    await expect(pageResponse(page("/privacy.html"), store, keepAlive)).rejects.toThrow(
      "Failed to fetch",
    );
  });
});

describe("assetResponse", () => {
  const asset = new Request(url("/css/base.css"));

  it("fetches and stores an asset it has not seen", async () => {
    const { caches, store, keepAlive } = setup(online("v1"));
    await expect(text(assetResponse(asset, store, keepAlive))).resolves.toBe("v1");
    expect((await caches.open("mashup-v2")).entries.has(url("/css/base.css"))).toBe(true);
  });

  it("answers from the cache at once and refreshes it in the background", async () => {
    const { caches, store, keepAlive, settled } = setup(online("v2"));
    const shelf = await caches.open("mashup-v2");
    await shelf.put(url("/css/base.css"), new Response("v1"));
    await expect(text(assetResponse(asset, store, keepAlive))).resolves.toBe("v1");
    await settled();
    await expect(
      text(shelf.match(url("/css/base.css")).then((r) => r ?? Response.error())),
    ).resolves.toBe("v2");
  });

  it("keeps the stored copy when the refresh fails offline", async () => {
    const { caches, store, keepAlive, settled } = setup(offline);
    const shelf = await caches.open("mashup-v2");
    await shelf.put(url("/css/base.css"), new Response("v1"));
    await expect(text(assetResponse(asset, store, keepAlive))).resolves.toBe("v1");
    await expect(settled()).resolves.toEqual([undefined]);
    expect(shelf.entries.has(url("/css/base.css"))).toBe(true);
  });
});
