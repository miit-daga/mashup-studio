import { beforeAll, describe, expect, it, vi } from "vitest";
import { MemoryCaches } from "./test-support/caches";

/** The service worker's global scope, reduced to what sw.ts wires up. */
type Listener = (event: FakeEvent) => void;

interface FakeEvent {
  readonly request?: { readonly method: string; readonly mode: string; readonly url: string };
  readonly waitUntil: (work: Promise<void>) => void;
  readonly respondWith: (answer: Promise<Response>) => void;
}

const listeners = new Map<string, Listener>();
const caches = new MemoryCaches();
const scope = {
  caches,
  location: { origin: "https://mashup.example" },
  skipWaiting: vi.fn(() => Promise.resolve()),
  clients: { claim: vi.fn(() => Promise.resolve()) },
  addEventListener: (type: string, listener: Listener) => {
    listeners.set(type, listener);
  },
};

/** Fires one event and returns what the worker waited for and answered with. */
function fire(type: string, request?: FakeEvent["request"]) {
  const waited: Promise<void>[] = [];
  let answer: Promise<Response> | undefined;
  listeners.get(type)?.({
    ...(request === undefined ? {} : { request }),
    waitUntil: (work) => waited.push(work),
    respondWith: (response) => {
      answer = response;
    },
  });
  return { waited: Promise.all(waited), answer };
}

beforeAll(async () => {
  vi.stubGlobal("self", scope);
  vi.stubGlobal("SW_VERSION", "test1");
  vi.stubGlobal(
    "fetch",
    vi.fn(() => Promise.resolve(new Response("network"))),
  );
  await import("./sw");
});

describe("service worker", () => {
  it("precaches into this version's cache on install, then takes over", async () => {
    await fire("install").waited;
    expect((await caches.open("mashup-test1")).added).toContain(
      "https://mashup.example/studio/ reload",
    );
    expect(scope.skipWaiting).toHaveBeenCalled();
  });

  it("removes older caches on activate and controls open pages", async () => {
    await caches.open("mashup-old");
    await fire("activate").waited;
    expect(await caches.keys()).toEqual(["mashup-test1"]);
    expect(scope.clients.claim).toHaveBeenCalled();
  });

  it("answers pages and assets from the site", async () => {
    const page = { method: "GET", mode: "navigate", url: "https://mashup.example/tools/" };
    const asset = new Request("https://mashup.example/css/tools.css");
    await expect(fire("fetch", page).answer?.then((r) => r.text())).resolves.toBe("network");
    await expect(fire("fetch", asset).answer?.then((r) => r.text())).resolves.toBe(
      "stored https://mashup.example/css/tools.css",
    );
  });

  it("leaves the local helper and other sites alone", () => {
    const helper = new Request("http://127.0.0.1:8765/health");
    expect(fire("fetch", helper).answer).toBeUndefined();
  });
});
