// @vitest-environment happy-dom
import type { Active } from "@dnd-kit/core";
import { act, cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { loadSaved } from "@/boundary/saved-state";
import { dragAnnouncements } from "./song-drag";
import {
  analysisFixture,
  card,
  fakeEngine,
  inCard,
  openReady,
  openStudio,
  settle,
  storedSong,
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

const CARD_GAP = 300;
const CARD_HEIGHT = 280;
const LINE_HEIGHT = 40;

/**
 * happy-dom lays nothing out: give each card (and what is inside it) a place, one below the
 * other, so the keyboard can move from card to card. The floating copy of a dragged song starts
 * where that song's card is.
 */
function layOutCards(): void {
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (
    this: HTMLElement,
  ) {
    const inner = this.querySelector("[data-song]");
    const song =
      inner ?? this.closest("[data-song]") ?? document.querySelector("[data-dragging] [data-song]");
    const index = Number(song?.getAttribute("data-song") ?? "0");
    return new DOMRect(0, index * CARD_GAP, 600, inner === null ? LINE_HEIGHT : CARD_HEIGHT);
  });
}

const handle = (index: number): HTMLElement =>
  screen.getByRole("button", { name: `Drag to reorder song ${String(index + 1)}` });

/** Presses a key on the focused handle and lets the drag catch up. */
async function press(code: string, index: number): Promise<void> {
  fireEvent.keyDown(handle(index), { code, key: code === "Space" ? " " : code });
  await settle();
}

/** Which side of song `index` the drop line is on, if it is on that song. */
const dropLineAt = (index: number): string | null | undefined =>
  card(index)
    .closest("[data-song]")
    ?.parentElement?.querySelector("[data-drop-line]")
    ?.getAttribute("data-drop-line");

const order = (studio: { saved: { rows: readonly { key: string }[] } }): string[] =>
  studio.saved.rows.map((row) => row.key);

describe("Dragging songs into a new order", () => {
  it("gives every song a named drag handle that explains the keys", () => {
    openStudio([{}, {}, {}]);
    const grip = handle(1);
    expect(grip.tagName).toBe("BUTTON");
    const help = document.getElementById(grip.getAttribute("aria-describedby") ?? "");
    expect(help?.textContent).toBe(
      "Press Space to pick up this song. Use the up and down arrow keys to move it, Space to drop it, or Escape to cancel.",
    );
  });

  it("moves a song with Space, the arrow keys and Space, saying each step", async () => {
    const { studio, keys } = await openReady(3);
    layOutCards();
    await press("Space", 0);
    expect(await screen.findByText("Picked up Song 1, song 1 of 3.")).toBeTruthy();
    expect(card(0).closest("[data-dragging]")).not.toBeNull();
    await press("ArrowDown", 0);
    expect(await screen.findByText("Moved to position 2.")).toBeTruthy();
    await press("ArrowDown", 0);
    expect(await screen.findByText("Moved to position 3.")).toBeTruthy();
    expect(dropLineAt(2)).toBe("after");
    await press("Space", 0);
    expect(await screen.findByText("Dropped at position 3.")).toBeTruthy();
    expect(order(studio)).toEqual([keys[1], keys[2], keys[0]]);
    expect(titles()).toEqual(["Song 2", "Song 3", "Song 1"]);
    expect(loadSaved().rows.map((row) => row.key)).toEqual([keys[1], keys[2], keys[0]]);
  });

  it("counts every arrow press even when they come faster than the page can scroll", async () => {
    const { studio, keys } = await openReady(3);
    layOutCards();
    await press("Space", 0);
    fireEvent.keyDown(handle(0), { code: "ArrowDown", key: "ArrowDown" });
    fireEvent.keyDown(handle(0), { code: "ArrowDown", key: "ArrowDown" });
    await press("Space", 0);
    expect(await screen.findByText("Dropped at position 3.")).toBeTruthy();
    expect(order(studio)).toEqual([keys[1], keys[2], keys[0]]);
  });

  it("marks the place above a song when one is dragged up to it", async () => {
    await openReady(3);
    layOutCards();
    await press("Space", 2);
    await press("ArrowUp", 2);
    expect(dropLineAt(1)).toBe("before");
  });

  it("puts a song back where it was on Escape", async () => {
    const { studio, keys } = await openReady(3);
    layOutCards();
    await press("Space", 1);
    await press("ArrowDown", 1);
    await press("Escape", 1);
    expect(await screen.findByText("Reorder cancelled.")).toBeTruthy();
    expect(order(studio)).toEqual(keys);
    expect(card(1).closest("[data-dragging]")).toBeNull();
  });

  it("moves a song exactly as the move buttons do", async () => {
    const transitions = (["echo", "cut"] as const).map((type) => ({ type, bars: 4, riser: true }));
    const dragged = await openReady(3, { transitions });
    layOutCards();
    await press("Space", 0);
    await press("ArrowDown", 0);
    await press("ArrowDown", 0);
    await press("Space", 0);
    const dropped = dragged.studio.saved;
    cleanup();
    const pressed = await openReady(3, { transitions });
    fireEvent.click(inCard(0).getByRole("button", { name: "Move song 1 down" }));
    fireEvent.click(inCard(1).getByRole("button", { name: "Move song 2 down" }));
    expect(dropped.transitions).toEqual(pressed.studio.saved.transitions);
    expect(dropped.rows.map((row) => row.title)).toEqual(
      pressed.studio.saved.rows.map((row) => row.title),
    );
  });

  it("keeps the order when a song is dropped where it was", async () => {
    const { studio, keys } = await openReady(2);
    layOutCards();
    await press("Space", 0);
    await press("ArrowUp", 0);
    await press("ArrowRight", 0);
    expect(dropLineAt(1)).toBeUndefined();
    await press("Space", 0);
    expect(await screen.findByText("Dropped at position 1.")).toBeTruthy();
    expect(order(studio)).toEqual(keys);
  });

  it("keeps the order a suggestion can undo, as the move buttons do", async () => {
    const engine = fakeEngine();
    const { studio, keys } = openStudio(
      [storedSong("Fast"), storedSong("Slow"), storedSong("Middle")],
      { engine },
    );
    const tempos = new Map(keys.map((key, i) => [key, [140, 100, 120][i] ?? 120]));
    engine.load.mockImplementation((id) =>
      Promise.resolve(analysisFixture({ bpm: tempos.get(id) ?? 120 })),
    );
    await waitFor(() => {
      expect(keys.every((key) => studio.ready(key))).toBe(true);
    });
    layOutCards();
    fireEvent.click(screen.getByRole("button", { name: "Suggest an order" }));
    expect(titles()).toEqual(["Slow", "Middle", "Fast"]);
    await press("Space", 0);
    await press("ArrowDown", 0);
    await press("Space", 0);
    expect(titles()).toEqual(["Middle", "Slow", "Fast"]);
    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(titles()).toEqual(["Fast", "Slow", "Middle"]);
  });

  it("leaves only the move buttons without drag and drop", async () => {
    const { studio, keys } = await openReady(2, { dragKit: null });
    expect(screen.queryByRole("button", { name: /^Drag to reorder/ })).toBeNull();
    fireEvent.click(inCard(0).getByRole("button", { name: "Move song 1 down" }));
    expect(order(studio)).toEqual([keys[1], keys[0]]);
  });
});

describe("dragAnnouncements", () => {
  it("says when the song is over no place and names untitled songs", async () => {
    const { controller, keys } = await openReady(1);
    controller.editRow(keys[0] ?? "", { title: "" });
    const announcements = dragAnnouncements(controller);
    const active: Active = {
      id: keys[0] ?? "",
      data: { current: undefined },
      rect: { current: { initial: null, translated: null } },
    };
    expect(announcements.onDragStart({ active })).toBe("Picked up Untitled song, song 1 of 1.");
    expect(announcements.onDragOver({ active, over: null })).toBe(
      "Not over a song. Dropping here keeps the order.",
    );
  });
});

describe("focus after a drop", () => {
  it("leaves focus on the dropped song's handle", async () => {
    await openReady(2);
    layOutCards();
    handle(0).focus();
    await press("Space", 0);
    await press("ArrowDown", 0);
    await press("Space", 0);
    await act(async () => {
      await new Promise((resolve) => requestAnimationFrame(resolve));
    });
    expect(document.activeElement).toBe(handle(1));
  });
});
