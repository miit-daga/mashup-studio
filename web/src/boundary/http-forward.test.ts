import { afterEach, describe, expect, it, vi } from "vitest";
import { forward } from "./http";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("forward", () => {
  it("sends the request with a timeout and returns error responses as they are", async () => {
    const missing = new Response("Not found", { status: 404 });
    const fetchMock = vi.fn<(request: Request, init?: RequestInit) => Promise<Response>>(() =>
      Promise.resolve(missing),
    );
    vi.stubGlobal("fetch", fetchMock);
    const request = new Request("https://mashup.example/tools/");
    await expect(forward(request)).resolves.toBe(missing);
    expect(fetchMock.mock.calls[0]?.[0]).toBe(request);
    expect(fetchMock.mock.calls[0]?.[1]?.signal).toBeInstanceOf(AbortSignal);
  });
});
