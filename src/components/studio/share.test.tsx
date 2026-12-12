// @vitest-environment happy-dom
import { act, cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fetchFromYouTube, helperAvailable } from "@/boundary/helper";
import { decodeRecipe, encodeRecipe, recipeOf } from "@/boundary/recipe";
import { deleteSongFile } from "@/boundary/store";
import { DEFAULT_SETTINGS, newRow, type Saved } from "@/lib/studio/model";
import { LINK_CONTENTS } from "./share-flow";
import { inCard, openStudio, storedSong, titles } from "./test-support/studio-page";

vi.mock("@/boundary/decode");
vi.mock("@/boundary/helper");
vi.mock("@/boundary/log");
vi.mock("@/boundary/store");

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
const filesOnly: Saved = { ...shared, rows: shared.rows.slice(1), transitions: [] };
const twoVideos: Saved = {
  ...shared,
  rows: [shared.rows[0] ?? newRow(), { ...newRow(), source: "youtube", origin: LINK }],
};

const question = (): Promise<HTMLElement> => screen.findByRole("alertdialog");

/** Waits for the question and answers it with the named button. */
async function answer(name: string): Promise<void> {
  fireEvent.click(within(await question()).getByRole("button", { name }));
}

/** Puts a medley link in the address bar without a hashchange event, as on page load. */
async function arriveWith(saved: Saved): Promise<void> {
  history.replaceState(null, "", `/studio/#mix=${await encodeRecipe(recipeOf(saved))}`);
}

const rowTitles = (saved: Saved): string[] => saved.rows.map((row) => row.title);

beforeEach(() => {
  vi.mocked(helperAvailable).mockResolvedValue(false);
});

afterEach(() => {
  cleanup();
  history.replaceState(null, "", "/studio/");
  vi.unstubAllGlobals();
  vi.resetAllMocks();
  vi.restoreAllMocks();
});

describe("Share", () => {
  it("copies a link to the studio holding the recipe and says what it holds", async () => {
    const write = vi.spyOn(navigator.clipboard, "writeText").mockResolvedValue();
    const { studio } = openStudio([storedSong("One"), storedSong("Two")]);
    fireEvent.click(screen.getByRole("button", { name: "Share" }));
    await waitFor(() => {
      expect(write).toHaveBeenCalled();
    });
    const url = new URL(String(write.mock.calls[0]?.[0]));
    expect(url.pathname).toBe("/studio/");
    expect(await decodeRecipe(url.hash.slice("#mix=".length))).toEqual({
      recipe: recipeOf(studio.saved),
    });
    expect(await screen.findByText("Link copied.")).toBeTruthy();
    expect(screen.getByText(LINK_CONTENTS)).toBeTruthy();
  });

  it("shows the link in a field to copy by hand when copying fails", async () => {
    vi.spyOn(navigator.clipboard, "writeText").mockRejectedValue(new Error("denied"));
    openStudio([storedSong("One")]);
    fireEvent.click(screen.getByRole("button", { name: "Share" }));
    const field = await screen.findByRole<HTMLInputElement>("textbox", {
      name: "Copy this link by hand",
    });
    expect(field.value).toMatch(/\/studio\/#mix=z/);
    await waitFor(() => {
      expect(document.activeElement).toBe(field);
    });
    const panel = screen.getByRole("region", { name: "Share link" });
    fireEvent.click(within(panel).getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("textbox", { name: "Copy this link by hand" })).toBeNull();
  });

  it("asks for a song before sharing an empty studio", async () => {
    const write = vi.spyOn(navigator.clipboard, "writeText");
    openStudio([{}, {}]);
    fireEvent.click(screen.getByRole("button", { name: "Share" }));
    expect(await screen.findByText("Add a song before sharing.")).toBeTruthy();
    expect(write).not.toHaveBeenCalled();
  });
});

describe("Opening a shared link", () => {
  it("fills an empty studio without asking when the link has no YouTube songs", async () => {
    await arriveWith(filesOnly);
    const { studio } = openStudio([{}]);
    await waitFor(() => {
      expect(rowTitles(studio.saved)).toEqual(["Second song"]);
    });
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(location.hash).toBe("");
    expect(titles()).toEqual(["Add the file: Second song.mp3"]);
  });

  it("asks before a link makes the helper download YouTube songs, and can say not now", async () => {
    await arriveWith(shared);
    const { studio } = openStudio([{}, {}]);
    expect(
      within(await question()).getByText(
        "It has 1 YouTube song. The helper on your computer downloads it when you open it.",
      ),
    ).toBeTruthy();
    expect(within(await question()).getByRole("button", { name: "Open the medley" })).toBeTruthy();
    await answer("Not now");
    await waitFor(() => {
      expect(location.hash).toBe("");
    });
    expect(fetchFromYouTube).not.toHaveBeenCalled();
    expect(rowTitles(studio.saved)).toEqual(["", ""]);
  });

  it("counts the YouTube songs a link would download", async () => {
    await arriveWith(twoVideos);
    openStudio([{}]);
    expect(
      within(await question()).getByText(
        "It has 2 YouTube songs. The helper on your computer downloads them when you open it.",
      ),
    ).toBeTruthy();
  });

  it("fills an empty studio after the question and clears the link from the address bar", async () => {
    await arriveWith(shared);
    const { studio } = openStudio([{}, {}]);
    await answer("Open the medley");
    await waitFor(() => {
      expect(rowTitles(studio.saved)).toEqual(["Shared one", "Second song"]);
    });
    expect(location.hash).toBe("");
    expect(studio.saved.rows[0]).toMatchObject({ start: "1:02.50", end: "1:34", pitch: 1 });
    expect(studio.saved.transitions).toEqual(shared.transitions);
    expect(studio.saved.settings.outro).toBe("cut");
    expect(screen.getByRole("combobox", { name: "Ending" }).textContent).toMatch(/Hard stop/);
    expect(inCard(0).getByRole<HTMLInputElement>("textbox", { name: "Start" }).value).toBe(
      "1:02.50",
    );
  });

  it("shows the helper guidance with the link filled in, and asks for the file by name", async () => {
    await arriveWith(shared);
    openStudio([{}, {}]);
    await answer("Open the medley");
    await waitFor(() => {
      expect(titles()).toEqual([
        "The YouTube helper isn't running on this computer. Set it up, start it, then try again.",
        "Add the file: Second song.mp3",
      ]);
    });
    expect(inCard(0).getByRole("link", { name: "Set it up" })).toBeTruthy();
    expect(
      inCard(0).getByRole<HTMLInputElement>("textbox", { name: "Or a YouTube link" }).value,
    ).toBe(LINK);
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
    await answer("Open the medley");
    await waitFor(() => {
      expect(studio.saved.rows[0]?.title).toBe("From YouTube");
    });
    expect(fetchFromYouTube).toHaveBeenCalledWith(LINK, expect.any(Function));
    expect(studio.saved.rows[0]).toMatchObject({ start: "1:02.50", end: "1:34" });
  });

  it("asks before replacing songs and keeps them when told to", async () => {
    await arriveWith(shared);
    const { studio, engine, keys } = openStudio([storedSong("Mine")]);
    await answer("Keep my songs");
    await waitFor(() => {
      expect(studio.runtimeOf(keys[0] ?? "")).toMatchObject({ status: "ready" });
    });
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(rowTitles(studio.saved)).toEqual(["Mine"]);
    expect(engine.load).toHaveBeenCalledTimes(1);
    expect(location.hash).toBe("");
  });

  it("treats closing the question with Escape as keeping the songs", async () => {
    await arriveWith(shared);
    const { studio } = openStudio([storedSong("Mine")]);
    fireEvent.keyDown(await question(), { key: "Escape" });
    await waitFor(() => {
      expect(location.hash).toBe("");
    });
    expect(rowTitles(studio.saved)).toEqual(["Mine"]);
  });

  it("replaces the songs after asking and forgets their audio", async () => {
    await arriveWith(shared);
    const { studio, engine, keys } = openStudio([storedSong("Mine")]);
    expect(
      within(await question()).getByText(
        "It replaces the songs in your studio. Their audio is removed from this browser. It has 1 YouTube song. The helper on your computer downloads it when you open it.",
      ),
    ).toBeTruthy();
    await answer("Replace my songs");
    await waitFor(() => {
      expect(rowTitles(studio.saved)).toEqual(["Shared one", "Second song"]);
    });
    expect(engine.drop).toHaveBeenCalledWith(keys[0]);
    expect(deleteSongFile).toHaveBeenCalledWith(keys[0]);
    expect(engine.load).not.toHaveBeenCalled();
  });

  it("says when a link is damaged and leaves the studio as it was", async () => {
    history.replaceState(null, "", "/studio/#mix=zAAAA");
    const { studio } = openStudio([storedSong("Mine")]);
    expect(
      await screen.findByText("This medley link is damaged or incomplete, so it was not opened."),
    ).toBeTruthy();
    expect(rowTitles(studio.saved)).toEqual(["Mine"]);
    expect(location.hash).toBe("");
  });

  it("opens a link pasted into the address bar while the studio is open", async () => {
    const { studio } = openStudio([{}, {}]);
    await arriveWith(shared);
    act(() => {
      window.dispatchEvent(new HashChangeEvent("hashchange"));
    });
    await answer("Open the medley");
    await waitFor(() => {
      expect(rowTitles(studio.saved)).toEqual(["Shared one", "Second song"]);
    });
  });

  it("stops listening for pasted links once the studio closes", async () => {
    const { controller, view } = openStudio([{}, {}]);
    view.unmount();
    await arriveWith(shared);
    window.dispatchEvent(new HashChangeEvent("hashchange"));
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(controller.share.question).toBeNull();
  });
});
