import "fake-indexeddb/auto";
import { describe, expect, it } from "vitest";
import { deleteSongFile, loadSongFile, saveSongFile } from "./store";

describe("song file store", () => {
  it("gives back a saved file", async () => {
    await saveSongFile("song-1", new Blob(["RIFF"], { type: "audio/wav" }));
    const loaded = await loadSongFile("song-1");
    expect(loaded).toBeInstanceOf(Blob);
    expect(await loaded?.text()).toBe("RIFF");
  });

  it("replaces a file saved under the same id", async () => {
    await saveSongFile("song-2", new Blob(["old"]));
    await saveSongFile("song-2", new Blob(["new"]));
    expect(await (await loadSongFile("song-2"))?.text()).toBe("new");
  });

  it("has nothing for an id it never saw", async () => {
    await expect(loadSongFile("never")).resolves.toBeNull();
  });

  it("forgets a deleted file", async () => {
    await saveSongFile("song-3", new Blob(["x"]));
    await deleteSongFile("song-3");
    await expect(loadSongFile("song-3")).resolves.toBeNull();
  });
});
