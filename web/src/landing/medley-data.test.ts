import { afterEach, describe, expect, it, vi } from "vitest";
import { loadMedley } from "./medley-data";

const medley = {
  duration: 100,
  points: 3,
  songs: [
    {
      title: "One",
      on: 0,
      off: 50,
      start: 0,
      end: 50,
      bpm: 100,
      key: "C major",
      amp: [1, 0, 0],
      gain: [1, 0.5, 0],
    },
  ],
  transitions: [{ at: 50, type: "fade", fade_out: 4, fade_in: 2 }],
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("loadMedley", () => {
  it("loads the sample medley", async () => {
    const fetchMock = vi.fn(() => Promise.resolve(Response.json(medley)));
    vi.stubGlobal("fetch", fetchMock);
    await expect(loadMedley("/data/medley.json")).resolves.toEqual(medley);
    expect(fetchMock).toHaveBeenCalledWith("/data/medley.json", expect.anything());
  });

  it.each([
    ["a single point", { ...medley, points: 1 }],
    ["no length", { ...medley, duration: 0 }],
    ["a song without a title", { ...medley, songs: [{ ...medley.songs[0], title: undefined }] }],
  ])("rejects data with %s", async (_label, data) => {
    vi.stubGlobal("fetch", () => Promise.resolve(Response.json(data)));
    await expect(loadMedley("/data/medley.json")).rejects.toThrow();
  });
});
