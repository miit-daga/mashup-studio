import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fetchFromYouTube, helperAvailable } from "./helper";

const HELPER_URL = "http://127.0.0.1:8765";

type Route = (init: RequestInit | undefined) => Response;

/** A fake helper: each path answers with the next response in its list (the last one repeats). */
function helper(routes: Record<string, Route[]>): ReturnType<typeof vi.fn> {
  const fetchMock = vi.fn((url: string, init?: RequestInit) => {
    const queue = routes[url.replace(HELPER_URL, "")] ?? [];
    const next = queue.length > 1 ? queue.shift() : queue[0];
    return next === undefined
      ? Promise.reject(new TypeError("Failed to fetch"))
      : Promise.resolve(next(init));
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

const job =
  (status: "running" | "done" | "error", extra: object = {}) =>
  () =>
    Response.json({
      id: "j1",
      video: "abcdefghijk",
      status,
      error: null,
      title: "A song",
      duration: 12,
      ...extra,
    });

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("helperAvailable", () => {
  it("is true when the helper answers its health check", async () => {
    helper({ "/health": [() => Response.json({ name: "mashup-helper", version: "1.0" })] });
    await expect(helperAvailable()).resolves.toBe(true);
  });

  it.each([
    ["nothing listens", {}],
    ["another program answers", { "/health": [() => Response.json({ name: "other" })] }],
  ])("is false when %s", async (_label, routes: Record<string, Route[]>) => {
    helper(routes);
    await expect(helperAvailable()).resolves.toBe(false);
  });
});

describe("fetchFromYouTube", () => {
  it("starts a job, waits for it and returns the audio", async () => {
    const fetchMock = helper({
      "/fetch": [job("running")],
      "/jobs/j1": [job("running"), job("done")],
      "/audio/abcdefghijk": [() => new Response(new Uint8Array([7, 8]))],
    });
    const statuses: string[] = [];
    const song = fetchFromYouTube("https://youtu.be/abcdefghijk", (message) => {
      statuses.push(message);
    });
    await vi.advanceTimersByTimeAsync(700);
    const fetched = await song;
    expect(fetched.video).toBe("abcdefghijk");
    expect(fetched.title).toBe("A song");
    expect([...new Uint8Array(fetched.bytes)]).toEqual([7, 8]);
    expect(statuses).toEqual(["Downloading from YouTube", "Loading audio"]);
    expect(fetchMock).toHaveBeenCalledWith(
      `${HELPER_URL}/fetch`,
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ url: "https://youtu.be/abcdefghijk" }),
      }),
    );
  });

  it("names the song after its video id when the helper has no title", async () => {
    helper({
      "/fetch": [job("done", { title: null })],
      "/jobs/j1": [job("done", { title: null })],
      "/audio/abcdefghijk": [() => new Response(new Uint8Array([1]))],
    });
    const fetched = await fetchFromYouTube("u", () => undefined);
    expect(fetched.title).toBe("abcdefghijk");
  });

  it.each([
    ["the helper's message", "Video unavailable", "Video unavailable"],
    ["a general message", null, "Download failed."],
  ])("reports a failed download with %s", async (_label, error, expected) => {
    helper({ "/fetch": [job("running")], "/jobs/j1": [job("error", { error })] });
    await expect(fetchFromYouTube("u", () => undefined)).rejects.toThrow(expected);
  });

  it("passes on the helper's refusal of a link", async () => {
    helper({ "/fetch": [() => Response.json({ detail: "Not a YouTube link" }, { status: 400 })] });
    await expect(fetchFromYouTube("u", () => undefined)).rejects.toThrow("Not a YouTube link");
  });
});
