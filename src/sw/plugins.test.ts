import { describe, expect, it, vi } from "vitest";
import { offlineFallback, storableOnly, withoutQuery } from "./plugins";

const ORIGIN = "https://mashup.miitdaga.in";
const request = (path: string) => new Request(`${ORIGIN}${path}`);

describe("storableOnly", () => {
  it("stores complete answers and refuses errors", async () => {
    const ok = new Response("page");
    await expect(storableOnly.cacheWillUpdate({ response: ok })).resolves.toBe(ok);
    const missing = new Response("gone", { status: 404 });
    await expect(storableOnly.cacheWillUpdate({ response: missing })).resolves.toBeNull();
  });
});

describe("withoutQuery", () => {
  it("keys pages by path only", async () => {
    await expect(
      withoutQuery.cacheKeyWillBeUsed({ request: request("/studio/?utm=x") }),
    ).resolves.toBe(`${ORIGIN}/studio/`);
  });
});

describe("offlineFallback", () => {
  it("answers a studio URL that was never stored with the stored studio", async () => {
    const studio = new Response("studio");
    const stored = vi.fn(() => Promise.resolve(studio));
    const plugin = offlineFallback(stored);
    await expect(plugin.handlerDidError({ request: request("/studio/old-link/") })).resolves.toBe(
      studio,
    );
    expect(stored).toHaveBeenCalledWith(`${ORIGIN}/studio/`);
  });

  it("lets any other page fail as it would without the cache", async () => {
    const stored = vi.fn(() => Promise.resolve(new Response("studio")));
    const plugin = offlineFallback(stored);
    await expect(plugin.handlerDidError({ request: request("/privacy/") })).resolves.toBe(
      undefined,
    );
    expect(stored).not.toHaveBeenCalled();
  });
});
