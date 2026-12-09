// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fetchFromYouTube, helperAvailable } from "../boundary/helper";
import { decodeRecipe, encodeRecipe, LINK_DAMAGED, recipeOf } from "../boundary/recipe";
import { deleteSongFile } from "../boundary/store";
import { find } from "./dom";
import { DEFAULT_SETTINGS, newRow, type Saved } from "./model";
import { button, cards, inCard, openStudio, storedSong } from "./test-support/studio-page";

vi.mock("../boundary/decode");
vi.mock("../boundary/helper");
vi.mock("../boundary/log");
vi.mock("../boundary/store");

const LINK = "https://www.youtube.com/watch?v=abcdefghijk";

const shared: Saved = {
  rows: [
    {
      ...newRow(),
      source: "youtube",
      origin: LINK,
      title: "Shared one",
      start: "1:02.50",
      end: "1:34",
      pitch: 1,
    },
    { ...newRow(), source: "file", origin: "Second song.mp3", title: "Second song", end: "0:50" },
  ],
  transitions: [{ type: "cut", bars: 1, riser: false }],
  settings: { ...DEFAULT_SETTINGS, outro: "cut" },
};

const titles = (): (string | null)[] =>
  cards().map((card) => find(card, ".song-title", HTMLElement).textContent);
const toastText = (): string | null | undefined => document.querySelector(".toast")?.textContent;
const dialog = (): HTMLDialogElement => find(document, "#dlg-replace", HTMLDialogElement);
const filesOnly: Saved = { ...shared, rows: shared.rows.slice(1), transitions: [] };

/** Waits for the question and answers it with the button of that class. */
async function answer(action: ".act-keep" | ".act-replace"): Promise<void> {
  await vi.waitFor(() => {
    expect(dialog().open).toBe(true);
  });
  find(dialog(), action, HTMLButtonElement).click();
}

/** Puts a medley link in the address bar without a hashchange event, as on page load. */
async function arriveWith(saved: Saved): Promise<void> {
  history.replaceState(null, "", `/studio/#mix=${await encodeRecipe(saved)}`);
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  vi.mocked(helperAvailable).mockResolvedValue(false);
});

afterEach(() => {
  history.replaceState(null, "", "/studio/");
  vi.useRealTimers();
  vi.resetAllMocks();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("Share", () => {
  it("copies a link to the studio holding the recipe and says what it holds", async () => {
    const write = vi.spyOn(navigator.clipboard, "writeText").mockResolvedValue();
    const { studio } = openStudio([storedSong("One"), storedSong("Two")]);
    button("#btn-share").click();
    await vi.waitFor(() => {
      expect(write).toHaveBeenCalled();
    });
    const url = new URL(String(write.mock.calls[0]?.[0]));
    expect(url.pathname).toBe("/studio/");
    expect(await decodeRecipe(url.hash.slice("#mix=".length))).toEqual({
      recipe: recipeOf(studio.saved),
    });
    expect(toastText()).toBe(
      "Link copied. It holds song names, YouTube links, file names and times; no audio.",
    );
  });

  it("shows the link in a field to copy by hand when copying fails", async () => {
    vi.spyOn(navigator.clipboard, "writeText").mockRejectedValue(new Error("denied"));
    openStudio([storedSong("One")]);
    button("#btn-share").click();
    await vi.waitFor(() => {
      expect(find(document, "#share-panel", HTMLElement).hidden).toBe(false);
    });
    expect(find(document, "#share-link", HTMLInputElement).value).toMatch(/\/studio\/#mix=z/);
    button("#btn-share-close").click();
    expect(find(document, "#share-panel", HTMLElement).hidden).toBe(true);
  });

  it("asks for a song before sharing an empty studio", () => {
    const write = vi.spyOn(navigator.clipboard, "writeText");
    openStudio([{}, {}]);
    button("#btn-share").click();
    expect(toastText()).toBe("Add a song before sharing.");
    expect(write).not.toHaveBeenCalled();
  });
});

describe("Opening a shared link", () => {
  it("fills an empty studio without asking when the link has no YouTube songs", async () => {
    await arriveWith(filesOnly);
    const { studio } = openStudio([{}]);
    await vi.waitFor(() => {
      expect(studio.saved.rows.map((row) => row.title)).toEqual(["Second song"]);
    });
    expect(dialog().open).toBe(false);
    expect(location.hash).toBe("");
  });

  it("asks before a link makes the helper download YouTube songs", async () => {
    await arriveWith(shared);
    const { studio } = openStudio([{}, {}]);
    await vi.waitFor(() => {
      expect(dialog().open).toBe(true);
    });
    expect(find(dialog(), ".dlg-body", HTMLElement).textContent).toBe(
      "It has 1 YouTube song. The helper on your computer downloads it when you open it.",
    );
    expect(find(dialog(), ".act-replace", HTMLButtonElement).textContent).toBe("Open the medley");
    find(dialog(), ".act-keep", HTMLButtonElement).click();
    await vi.waitFor(() => {
      expect(location.hash).toBe("");
    });
    expect(fetchFromYouTube).not.toHaveBeenCalled();
    expect(studio.saved.rows.map((row) => row.title)).toEqual(["", ""]);
  });

  it("fills an empty studio after the question and clears the link from the address bar", async () => {
    await arriveWith(shared);
    const { studio } = openStudio([{}, {}]);
    await answer(".act-replace");
    await vi.waitFor(() => {
      expect(studio.saved.rows.map((row) => row.title)).toEqual(["Shared one", "Second song"]);
    });
    expect(location.hash).toBe("");
    expect(studio.saved.rows[0]).toMatchObject({ start: "1:02.50", end: "1:34", pitch: 1 });
    expect(studio.saved.transitions).toEqual(shared.transitions);
    expect(find(document, "#s-outro", HTMLSelectElement).value).toBe("cut");
    expect(inCard(0, ".in-start", HTMLInputElement).value).toBe("1:02.50");
  });

  it("shows the helper guidance with the link filled in, and asks for the file by name", async () => {
    await arriveWith(shared);
    openStudio([{}, {}]);
    await answer(".act-replace");
    await vi.waitFor(() => {
      expect(titles()).toEqual([
        "The YouTube helper isn't running on this computer. Set it up, start it, then try again.",
        "Add the file: Second song.mp3",
      ]);
    });
    expect(inCard(0, ".yt", HTMLElement).classList.contains("off")).toBe(true);
    expect(inCard(0, ".in-url", HTMLInputElement).value).toBe(LINK);
  });

  it("downloads the YouTube songs through the helper and keeps the shared times", async () => {
    vi.mocked(helperAvailable).mockResolvedValue(true);
    vi.mocked(fetchFromYouTube).mockResolvedValue({
      video: "abcdefghijk",
      title: "From YouTube",
      bytes: new ArrayBuffer(4),
    });
    await arriveWith(shared);
    const { studio } = openStudio([{}, {}]);
    await answer(".act-replace");
    await vi.waitFor(() => {
      expect(studio.saved.rows[0]?.title).toBe("From YouTube");
    });
    expect(fetchFromYouTube).toHaveBeenCalledWith(LINK, expect.any(Function));
    expect(studio.saved.rows[0]).toMatchObject({ start: "1:02.50", end: "1:34" });
  });

  it("asks before replacing songs and keeps them when told to", async () => {
    await arriveWith(shared);
    const { studio, engine, keys } = openStudio([storedSong("Mine")]);
    await vi.waitFor(() => {
      expect(dialog().open).toBe(true);
    });
    find(dialog(), ".act-keep", HTMLButtonElement).click();
    await vi.waitFor(() => {
      expect(studio.runtimeOf(keys[0] ?? "")).toMatchObject({ status: "ready" });
    });
    expect(dialog().open).toBe(false);
    expect(studio.saved.rows.map((row) => row.title)).toEqual(["Mine"]);
    expect(engine.load).toHaveBeenCalledTimes(1);
    expect(location.hash).toBe("");
  });

  it("treats closing the question with Escape as keeping the songs", async () => {
    await arriveWith(shared);
    const { studio } = openStudio([storedSong("Mine")]);
    await vi.waitFor(() => {
      expect(dialog().open).toBe(true);
    });
    dialog().dispatchEvent(new Event("cancel"));
    await vi.waitFor(() => {
      expect(location.hash).toBe("");
    });
    expect(studio.saved.rows.map((row) => row.title)).toEqual(["Mine"]);
  });

  it("replaces the songs after asking and forgets their audio", async () => {
    await arriveWith(shared);
    const { studio, engine, keys } = openStudio([storedSong("Mine")]);
    await vi.waitFor(() => {
      expect(dialog().open).toBe(true);
    });
    expect(find(dialog(), ".dlg-body", HTMLElement).textContent).toBe(
      "It replaces the songs in your studio. Their audio is removed from this browser. It has 1 YouTube song. The helper on your computer downloads it when you open it.",
    );
    find(dialog(), ".act-replace", HTMLButtonElement).click();
    await vi.waitFor(() => {
      expect(studio.saved.rows.map((row) => row.title)).toEqual(["Shared one", "Second song"]);
    });
    expect(engine.drop).toHaveBeenCalledWith(keys[0]);
    expect(deleteSongFile).toHaveBeenCalledWith(keys[0]);
    expect(engine.load).not.toHaveBeenCalled();
  });

  it("says when a link is damaged and leaves the studio as it was", async () => {
    history.replaceState(null, "", "/studio/#mix=zAAAA");
    const { studio } = openStudio([storedSong("Mine")]);
    await vi.waitFor(() => {
      expect(toastText()).toBe(LINK_DAMAGED);
    });
    expect(studio.saved.rows.map((row) => row.title)).toEqual(["Mine"]);
    expect(location.hash).toBe("");
  });

  it("opens a link pasted into the address bar while the studio is open", async () => {
    const { studio } = openStudio([{}, {}]);
    await arriveWith(shared);
    window.dispatchEvent(new HashChangeEvent("hashchange"));
    await answer(".act-replace");
    await vi.waitFor(() => {
      expect(studio.saved.rows.map((row) => row.title)).toEqual(["Shared one", "Second song"]);
    });
  });
});
