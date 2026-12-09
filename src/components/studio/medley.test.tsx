// @vitest-environment happy-dom
import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { loadSaved } from "@/boundary/saved-state";
import { loadSongFile } from "@/boundary/store";
import type { Analysis } from "@/engine/types";
import type { Transition } from "@/lib/studio/model";
import {
  analysisFixture,
  fakeEngine,
  heldRender,
  inCard,
  openReady,
  openStudio,
  part,
  settle,
  storedSong,
} from "./test-support/studio-page";

const SUGGEST_NOTE =
  "Experimental: picks a loud part that repeats, usually the chorus. Check it by ear.";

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

const MEDLEY_READY = "Your medley is ready. Play or download it in the mix bar.";

const medleyButton = (): HTMLButtonElement =>
  screen.getByRole<HTMLButtonElement>("button", { name: "Make my medley", hidden: true });

async function makeMedley(): Promise<void> {
  fireEvent.click(medleyButton());
  await settle();
}

/** The medley's status line. */
const medleyStatus = (): string => part("[data-medley-status]").textContent;

function clearTimes(index: number): void {
  for (const name of ["Start", "End"]) {
    fireEvent.input(inCard(index).getByRole("textbox", { name }), { target: { value: "" } });
  }
}

const highlighted = (): Analysis => analysisFixture({ highlight: { start: 10, end: 30 } });

describe("Make my medley", () => {
  it("is offered once a song has been added, with what it does", async () => {
    openStudio([{}, {}]);
    expect(medleyButton().closest("[hidden]")).not.toBeNull();
    cleanup();
    await openReady(1);
    expect(medleyButton().closest("[hidden]")).toBeNull();
    expect(
      screen.getByText(
        "Fills empty times with each song's best part, keeps your order, then renders.",
      ),
    ).toBeTruthy();
  });

  it("renders the songs as they are and hands the medley to the mix bar", async () => {
    const transitions: Transition[] = [{ type: "cut", bars: 1, riser: true }];
    const { engine, studio, keys } = await openReady(2, { transitions });
    const before = studio.saved;
    await makeMedley();
    await waitFor(() => {
      expect(medleyStatus()).toBe(MEDLEY_READY);
    });
    expect(engine.render).toHaveBeenCalledTimes(1);
    expect(studio.saved.rows).toEqual(before.rows);
    expect(studio.saved.transitions).toEqual(transitions);
    expect(studio.saved.rows.map((row) => row.key)).toEqual(keys);
    expect(screen.getByRole("link", { name: "Download MP3" })).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Play mix" }));
  });

  it("fills only the empty times with the suggested part and says which songs", async () => {
    const engine = fakeEngine();
    engine.load.mockImplementation(() => Promise.resolve(highlighted()));
    const { studio } = await openReady(3, { engine });
    clearTimes(1);
    fireEvent.input(inCard(2).getByRole("textbox", { name: "End" }), { target: { value: "" } });
    await makeMedley();
    await waitFor(() => {
      expect(medleyStatus()).toBe(`${MEDLEY_READY} Filled in empty times for songs 2 and 3.`);
    });
    expect(studio.saved.rows.map((row) => [row.start, row.end])).toEqual([
      ["0:04", "0:20"],
      ["0:10.00", "0:30.00"],
      ["0:04", "0:30.00"],
    ]);
    expect(engine.render.mock.calls[0]?.[0].songs.map((song) => song.end)).toEqual([20, 30, 30]);
    expect(inCard(1).getByText(SUGGEST_NOTE)).toBeTruthy();
    expect(loadSaved().rows[1]?.start).toBe("0:10.00");
  });

  it("never touches a time the user set", async () => {
    const engine = fakeEngine();
    engine.load.mockImplementation(() => Promise.resolve(highlighted()));
    const { studio } = await openReady(2, { engine });
    fireEvent.input(inCard(0).getByRole("textbox", { name: "Start" }), {
      target: { value: "0:20" },
    });
    fireEvent.input(inCard(0).getByRole("textbox", { name: "End" }), { target: { value: "" } });
    await makeMedley();
    expect(studio.saved.rows[0]?.start).toBe("0:20");
    expect(studio.saved.rows[0]?.end).toBe("0:30.00");
    expect(studio.saved.rows[1]).toMatchObject({ start: "0:04", end: "0:20" });
    expect(inCard(1).queryByText(SUGGEST_NOTE)).toBeNull();
  });

  it("waits for songs that are still loading, then makes the medley", async () => {
    const engine = fakeEngine();
    const loads: (() => void)[] = [];
    engine.load.mockImplementation(
      () =>
        new Promise((resolve) => {
          loads.push(() => {
            resolve(analysisFixture());
          });
        }),
    );
    openStudio([storedSong("One"), storedSong("Two")], { engine });
    await waitFor(() => {
      expect(loads).toHaveLength(2);
    });
    await makeMedley();
    expect(medleyStatus()).toBe(
      "Waiting for 2 songs to finish loading. Your medley renders right after.",
    );
    expect(medleyButton().getAttribute("aria-disabled")).toBe("true");
    loads[0]?.();
    await settle();
    expect(medleyStatus()).toBe(
      "Waiting for 1 song to finish loading. Your medley renders right after.",
    );
    expect(engine.render).not.toHaveBeenCalled();
    loads[1]?.();
    await waitFor(() => {
      expect(medleyStatus()).toBe(MEDLEY_READY);
    });
    expect(engine.render).toHaveBeenCalledTimes(1);
  });

  it("stops waiting when a song fails to load", async () => {
    const engine = fakeEngine();
    const fails: ((error: Error) => void)[] = [];
    engine.load.mockImplementation(
      () =>
        new Promise((_, reject) => {
          fails.push(reject);
        }),
    );
    openStudio([storedSong("One")], { engine });
    await waitFor(() => {
      expect(fails).toHaveLength(1);
    });
    await makeMedley();
    fails[0]?.(new Error("This file isn't audio"));
    await waitFor(() => {
      expect(medleyStatus()).toBe(
        "Song 1 couldn't load. This file isn't audio. Replace or remove it to make your medley.",
      );
    });
    expect(engine.render).not.toHaveBeenCalled();
    expect(medleyButton().getAttribute("aria-disabled")).toBeNull();
  });

  it("asks for the audio of a song this browser no longer has", async () => {
    const opened = openStudio([storedSong("One")]);
    vi.mocked(loadSongFile).mockResolvedValue(null);
    await waitFor(() => {
      expect(opened.studio.runtimeOf(opened.keys[0] ?? "").status).toBe("missing");
    });
    await makeMedley();
    expect(medleyStatus()).toBe("Song 1 has no audio yet. Add this song's audio again to use it.");
  });

  it("names an empty song", async () => {
    await openReady(1);
    fireEvent.click(screen.getByRole("button", { name: "Add song" }));
    await makeMedley();
    expect(medleyStatus()).toBe("Song 2 is empty. Add a song to it or remove it.");
  });

  it("asks for a song when there is none", async () => {
    const { controller } = openStudio([{}]);
    await controller.medley.make();
    expect(medleyStatus()).toBe("Add a song first, then make your medley.");
  });

  it("names a song whose time is not a time", async () => {
    const { engine } = await openReady(2);
    fireEvent.input(inCard(1).getByRole("textbox", { name: "End" }), {
      target: { value: "soon" },
    });
    await makeMedley();
    expect(medleyStatus()).toBe(
      "Song 2 has a start or end that isn't a time. Write it like 1:30, or clear it to use the song's best part.",
    );
    expect(engine.render).not.toHaveBeenCalled();
  });

  it("says when the render fails", async () => {
    const { engine } = await openReady(1);
    engine.render.mockRejectedValueOnce(new Error("Out of memory"));
    await makeMedley();
    await waitFor(() => {
      expect(medleyStatus()).toBe("Your medley didn't render. Out of memory. Try again.");
    });
  });

  it("waits for a render that is already running", async () => {
    const { engine, controller } = await openReady(1);
    const held = heldRender(engine);
    void controller.output.render();
    await settle();
    expect(medleyButton().getAttribute("aria-disabled")).toBe("true");
    await controller.medley.make();
    expect(medleyStatus()).toBe(
      "A render is already running. Make your medley once it has finished.",
    );
    held.finish();
    await settle();
    expect(medleyButton().getAttribute("aria-disabled")).toBeNull();
  });
});
