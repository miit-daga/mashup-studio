// @vitest-environment happy-dom
import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { helperAvailable } from "@/boundary/helper";
import { loadSaved } from "@/boundary/saved-state";
import { deleteSongFile, saveSongFile } from "@/boundary/store";
import {
  card,
  cards,
  dropZone,
  inCard,
  openReady,
  openStudio,
  titles,
} from "./test-support/studio-page";

vi.mock("@/boundary/decode");
vi.mock("@/boundary/helper");
vi.mock("@/boundary/log");
vi.mock("@/boundary/store");

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.resetAllMocks();
  vi.restoreAllMocks();
});

const transitionGroups = (): HTMLElement[] =>
  screen.queryAllByRole("group", { name: /^Transition from song/ });

describe("Song list", () => {
  it("shows a card per song with a transition between each pair", () => {
    openStudio([{}, {}, {}]);
    expect(cards()).toHaveLength(3);
    expect(transitionGroups()).toHaveLength(2);
    expect(titles()).toEqual(["Add a song", "Add a song", "Add a song"]);
  });

  it("brings back the songs stored in this browser and shows their waveform", async () => {
    const { engine } = await openReady(2);
    expect(engine.load).toHaveBeenCalledTimes(2);
    await waitFor(() => {
      expect(titles()).toEqual(["Song 1", "Song 2"]);
    });
    expect(inCard(0).getByRole("img", { name: /^Waveform/ })).toBeTruthy();
  });

  it("adds an empty song at the end and saves the list", () => {
    openStudio([{}, {}]);
    fireEvent.click(screen.getByRole("button", { name: "Add song" }));
    expect(cards()).toHaveLength(3);
    expect(loadSaved().rows).toHaveLength(3);
  });

  it("moves a song down and can't move the last one further", async () => {
    const { studio, keys } = await openReady(3);
    fireEvent.click(inCard(0).getByRole("button", { name: "Move song 1 down" }));
    expect(studio.saved.rows.map((row) => row.key)).toEqual([keys[1], keys[0], keys[2]]);
    expect(titles()).toEqual(["Song 2", "Song 1", "Song 3"]);
    expect(
      inCard(2).getByRole<HTMLButtonElement>("button", { name: "Move song 3 down" }).disabled,
    ).toBe(true);
    expect(
      inCard(0).getByRole<HTMLButtonElement>("button", { name: "Move song 1 up" }).disabled,
    ).toBe(true);
  });

  it("moves a song up", async () => {
    const { keys, studio } = await openReady(2);
    fireEvent.click(inCard(1).getByRole("button", { name: "Move song 2 up" }));
    expect(studio.saved.rows.map((row) => row.key)).toEqual([keys[1], keys[0]]);
  });

  it("removes a song and forgets its audio", async () => {
    const { studio, engine, keys } = await openReady(3);
    fireEvent.click(inCard(1).getByRole("button", { name: "Remove song 2" }));
    expect(engine.drop).toHaveBeenCalledWith(keys[1]);
    expect(deleteSongFile).toHaveBeenCalledWith(keys[1]);
    expect(titles()).toEqual(["Song 1", "Song 3"]);
    expect(studio.saved.transitions).toHaveLength(1);
  });

  it.each([
    [0, ["cut", "fade"]],
    [1, ["echo", "fade"]],
    [3, ["echo", "cut"]],
  ])("removing song %i keeps the other songs' transitions", (index, kept) => {
    const transitions = (["echo", "cut", "fade"] as const).map((type) => ({
      type,
      bars: 2,
      riser: false,
    }));
    const { studio } = openStudio([{}, {}, {}, {}], { transitions });
    fireEvent.click(
      within(card(index)).getByRole("button", { name: `Remove song ${String(index + 1)}` }),
    );
    expect(studio.saved.transitions.map((t) => t.type)).toEqual(kept);
  });

  it("leaves one empty song after removing the last one", () => {
    const { studio, keys } = openStudio([{}]);
    fireEvent.click(inCard(0).getByRole("button", { name: "Remove song 1" }));
    expect(cards()).toHaveLength(1);
    expect(studio.saved.rows[0]?.key).not.toBe(keys[0]);
  });

  it("saves an edited time and flags one that is not a time", () => {
    const { studio } = openStudio([{}, {}]);
    fireEvent.input(inCard(1).getByRole("textbox", { name: "Start" }), {
      target: { value: "0:42" },
    });
    expect(studio.saved.rows[1]?.start).toBe("0:42");
    expect(loadSaved().rows[1]?.start).toBe("0:42");
    fireEvent.input(inCard(1).getByRole("textbox", { name: "End" }), {
      target: { value: "soon" },
    });
    expect(inCard(1).getByRole("textbox", { name: "End" }).getAttribute("aria-invalid")).toBe(
      "true",
    );
    expect(inCard(1).getByText("Write a time like 1:30 or 90.")).toBeTruthy();
  });

  it("loads a chosen file into its song", async () => {
    const { studio, keys } = openStudio([{}, {}]);
    const picker = inCard(1).getByLabelText(/Drop an audio file here or/);
    fireEvent.change(picker, { target: { files: [new File(["RIFF"], "Tune_one.wav")] } });
    await waitFor(() => {
      expect(titles()[1]).toBe("Tune one");
    });
    expect(saveSongFile).toHaveBeenCalledWith(keys[1], expect.any(File));
    expect(studio.saved.rows[1]?.source).toBe("file");
    expect(inCard(1).getByText(/^Tune_one\.wav\. Drop another file or/)).toBeTruthy();
  });

  it("takes a dropped file and marks the zone while a file is over it", async () => {
    openStudio([{}]);
    const zone = dropZone(0);
    fireEvent.dragOver(zone);
    expect(zone.hasAttribute("data-over")).toBe(true);
    fireEvent.dragLeave(zone);
    expect(zone.hasAttribute("data-over")).toBe(false);
    fireEvent.drop(zone, { dataTransfer: { files: [new File(["RIFF"], "Dropped.mp3")] } });
    await waitFor(() => {
      expect(titles()[0]).toBe("Dropped");
    });
  });

  it("ignores a drop without files", () => {
    openStudio([{}]);
    const zone = dropZone(0);
    fireEvent.drop(zone, { dataTransfer: { files: [] } });
    expect(saveSongFile).not.toHaveBeenCalled();
  });

  it("asks for the helper when a YouTube link is used without it", async () => {
    vi.mocked(helperAvailable).mockResolvedValue(false);
    openStudio([{}, {}]);
    fireEvent.input(inCard(0).getByRole("textbox", { name: "Or a YouTube link" }), {
      target: { value: "https://youtu.be/abcdefghijk" },
    });
    fireEvent.click(inCard(0).getByRole("button", { name: "Get song" }));
    await waitFor(() => {
      expect(titles()[0]).toMatch(/^The YouTube helper isn't running/);
    });
    expect(inCard(0).getByRole("link", { name: "Set it up" }).getAttribute("href")).toBe(
      "/helper/",
    );
  });

  it("drops the helper note once the helper answers on start for someone who used it", async () => {
    vi.mocked(helperAvailable).mockResolvedValue(true);
    openStudio([{}], { helperSeen: true });
    await waitFor(() => {
      expect(inCard(0).queryByRole("link", { name: "Set it up" })).toBeNull();
    });
  });

  it("does not contact the helper on start for someone who never used it", () => {
    openStudio([{}]);
    expect(helperAvailable).not.toHaveBeenCalled();
    expect(inCard(0).getByText(/Needs the free helper running on your computer/)).toBeTruthy();
  });
});
