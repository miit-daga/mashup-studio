import { afterEach, describe, expect, it, vi } from "vitest";
import * as z from "zod/mini";
import { getBytes, getJson, HttpError } from "./http";

const schema = z.object({ name: z.string() });

function serve(response: Response) {
  const fetchMock = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>(() =>
    Promise.resolve(response),
  );
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("getJson", () => {
  it("parses the body with the schema", async () => {
    serve(Response.json({ name: "helper", extra: 1 }));
    await expect(getJson("/x", schema)).resolves.toEqual({ name: "helper" });
  });

  it("sends GET with a timeout signal and no body by default", async () => {
    const fetchMock = serve(Response.json({ name: "a" }));
    await getJson("/x", schema);
    const init = fetchMock.mock.calls[0]?.[1];
    expect(init?.method).toBe("GET");
    expect(init?.signal).toBeInstanceOf(AbortSignal);
    expect(init).not.toHaveProperty("body");
  });

  it("sends a POST body as JSON", async () => {
    const fetchMock = serve(Response.json({ name: "a" }));
    await getJson("/x", schema, { method: "POST", body: '{"url":"u"}' });
    expect(fetchMock).toHaveBeenCalledWith(
      "/x",
      expect.objectContaining({
        method: "POST",
        body: '{"url":"u"}',
        headers: { "Content-Type": "application/json" },
      }),
    );
  });

  it("rejects a body that does not match the schema", async () => {
    serve(Response.json({ name: 3 }));
    await expect(getJson("/x", schema)).rejects.toThrow();
  });

  it.each([
    ['{"detail": "Not a YouTube link"}', "Not a YouTube link"],
    ["plain failure", "Request failed (400)"],
  ])("turns an error response %s into an HttpError saying %s", async (body, message) => {
    serve(new Response(body, { status: 400 }));
    const error = await getJson("/x", schema).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(HttpError);
    expect(error).toMatchObject({ name: "HttpError", status: 400, message });
  });
});

describe("getBytes", () => {
  it("returns the body as bytes", async () => {
    serve(new Response(new Uint8Array([1, 2, 3])));
    const bytes = await getBytes("/audio");
    expect([...new Uint8Array(bytes)]).toEqual([1, 2, 3]);
  });

  it("fails on a server error", async () => {
    serve(new Response("", { status: 500 }));
    await expect(getBytes("/audio")).rejects.toThrow("Request failed (500)");
  });
});
