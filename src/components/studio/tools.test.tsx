// @vitest-environment happy-dom
import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Row, Transition } from "@/lib/studio/model";
import {
  analysisFixture,
  choose,
  fakeEngine,
  inCard,
  openStudio,
  part,
  rendered,
  storedSong,
} from "./test-support/studio-page";

const ORDER_NOTE = "Experimental: orders songs so tempo and key change smoothly. Check it by ear.";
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

/** Opens the studio with these songs, each analysed with its own tempo, and waits for a plan. */
async function openSongs(
  rows: readonly Partial<Row>[],
  tempos: readonly number[],
  transitions: readonly Transition[] = [],
) {
  const engine = fakeEngine();
  const opened = openStudio(rows, { transitions, engine });
  const bpm = new Map(opened.keys.map((key, i) => [key, tempos[i] ?? 120]));
  engine.load.mockImplementation((id) =>
    Promise.resolve(analysisFixture({ bpm: bpm.get(id) ?? 120 })),
  );
  await waitFor(() => {
    expect(opened.keys.filter((key) => opened.studio.ready(key))).toHaveLength(tempos.length);
  });
  return opened;
}

const titlesOf = (rows: readonly Row[]): string[] => rows.map((row) => row.title);
const startField = (): HTMLInputElement =>
  inCard(0).getByRole<HTMLInputElement>("textbox", { name: "Start" });

describe("Suggested part", () => {
  const highlight = { start: 62.5, end: 94 };

  it("fills a new song's empty times with the suggestion and says it is experimental", async () => {
    const engine = fakeEngine();
    engine.load.mockResolvedValue(analysisFixture({ duration: 200, highlight }));
    openStudio([{ source: "file", origin: "a.mp3", title: "A" }], { engine });
    expect(await screen.findByText(SUGGEST_NOTE)).toBeTruthy();
    expect(startField().value).toBe("1:02.50");
    expect(inCard(0).getByRole<HTMLInputElement>("textbox", { name: "End" }).value).toBe("1:34.00");
  });

  it("sets the times on request and hides the note once a time is edited", async () => {
    const engine = fakeEngine();
    engine.load.mockResolvedValue(analysisFixture({ duration: 200, highlight }));
    const { studio } = openStudio([storedSong("A")], { engine });
    const suggest = await screen.findByRole<HTMLButtonElement>("button", {
      name: "Suggest a part",
    });
    await waitFor(() => {
      expect(suggest.disabled).toBe(false);
    });
    expect(screen.queryByText(SUGGEST_NOTE)).toBeNull();
    fireEvent.click(suggest);
    expect(studio.saved.rows[0]).toMatchObject({ start: "1:02.50", end: "1:34.00" });
    expect(screen.getByText(SUGGEST_NOTE)).toBeTruthy();
    fireEvent.input(startField(), { target: { value: "1:00" } });
    expect(screen.queryByText(SUGGEST_NOTE)).toBeNull();
  });

  it("can't suggest a part for a song without a suggestion", async () => {
    const { studio, controller, keys } = await openSongs([storedSong("A")], [120]);
    expect(screen.getByRole<HTMLButtonElement>("button", { name: "Suggest a part" }).disabled).toBe(
      true,
    );
    controller.suggestPart(keys[0] ?? "");
    expect(studio.saved.rows[0]).toMatchObject({ start: "0:04", end: "0:20" });
  });
});

describe("Suggested order", () => {
  const three = [storedSong("Fast"), storedSong("Slow"), storedSong("Middle")];
  const orderButton = (): HTMLButtonElement =>
    screen.getByRole<HTMLButtonElement>("button", { name: "Suggest an order", hidden: true });

  it("is offered once there are three songs, and enabled once three have audio", () => {
    openStudio([{}, {}]);
    expect(orderButton().closest("[hidden]")).not.toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Add song" }));
    expect(orderButton().closest("[hidden]")).toBeNull();
    expect(orderButton().disabled).toBe(true);
    expect(screen.getByText(ORDER_NOTE)).toBeTruthy();
  });

  it("reorders the songs by tempo, keeps the transitions in place and can undo", async () => {
    const transitions: Transition[] = [
      { type: "echo", bars: 4, riser: false },
      { type: "cut", bars: 1, riser: true },
    ];
    const { studio } = await openSongs(three, [140, 100, 120], transitions);
    fireEvent.click(orderButton());
    expect(titlesOf(studio.saved.rows)).toEqual(["Slow", "Middle", "Fast"]);
    expect(studio.saved.transitions).toEqual(transitions);
    expect(screen.getByText("New order: Slow, Middle, Fast.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(titlesOf(studio.saved.rows)).toEqual(["Fast", "Slow", "Middle"]);
    expect(screen.getByText("Back to your order.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Undo" })).toBeNull();
  });

  it("keeps the first song first when asked", async () => {
    const { studio } = await openSongs(three, [140, 100, 120]);
    fireEvent.click(screen.getByRole("switch", { name: "Keep song 1 first" }));
    fireEvent.click(orderButton());
    expect(titlesOf(studio.saved.rows)).toEqual(["Fast", "Middle", "Slow"]);
  });

  it("says so when the order is already smooth", async () => {
    const { studio } = await openSongs(three, [100, 120, 140]);
    fireEvent.click(orderButton());
    expect(titlesOf(studio.saved.rows)).toEqual(["Fast", "Slow", "Middle"]);
    expect(
      screen.getByText("The current order already changes tempo and key smoothly."),
    ).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Undo" })).toBeNull();
  });

  it("leaves songs without audio where they are", async () => {
    const { studio } = await openSongs([...three, {}], [140, 100, 120]);
    fireEvent.click(orderButton());
    expect(titlesOf(studio.saved.rows)).toEqual(["Slow", "Middle", "Fast", ""]);
  });

  it("forgets the undo once the song list changes", async () => {
    await openSongs(three, [140, 100, 120]);
    fireEvent.click(orderButton());
    fireEvent.click(screen.getByRole("button", { name: "Add song" }));
    expect(screen.queryByRole("button", { name: "Undo" })).toBeNull();
    expect(screen.queryByText(/^New order/)).toBeNull();
  });
});

describe("Practice speed", () => {
  const two = [storedSong("A"), storedSong("B")];

  async function openTwo() {
    const opened = await openSongs(two, [120, 120]);
    await waitFor(() => {
      expect(opened.studio.plan).not.toBeNull();
    });
    return opened;
  }

  it("plays the mix slower with its pitch kept", async () => {
    const rate = vi.spyOn(HTMLMediaElement.prototype, "playbackRate", "set");
    const pitch = vi.spyOn(HTMLMediaElement.prototype, "preservesPitch", "set");
    await openTwo();
    await choose("Speed", "75%");
    expect(rate).toHaveBeenLastCalledWith(0.75);
    expect(pitch).toHaveBeenLastCalledWith(true);
  });

  it("offers a practice copy below 100% and downloads it with the speed in its name", async () => {
    const { engine } = await openTwo();
    expect(screen.queryByRole("button", { name: /copy$/ })).toBeNull();
    await choose("Speed", "80%");
    fireEvent.click(screen.getByRole("button", { name: "Make 80% copy" }));
    const link = await screen.findByRole("link", { name: "Download 80% MP3" });
    expect(engine.render).toHaveBeenCalledWith(expect.anything(), null, expect.any(Function), 0.8);
    expect(link.getAttribute("download")).toBe("medley-80pct.mp3");
    expect(screen.queryByRole("button", { name: "Make 80% copy" })).toBeNull();
    await choose("Speed", "100%");
    expect(screen.queryByRole("link", { name: /^Download 80%/ })).toBeNull();
  });

  it("names a WAV copy when there is no MP3", async () => {
    const { engine } = await openTwo();
    engine.render.mockImplementationOnce((project, _preview, progress) => {
      progress?.(0.5, "Slowing down for practice");
      return Promise.resolve(rendered(project, null));
    });
    await choose("Speed", "60%");
    fireEvent.click(screen.getByRole("button", { name: "Make 60% copy" }));
    const link = await screen.findByRole("link", { name: "Download 60% WAV" });
    expect(link.getAttribute("download")).toBe("medley-60pct.wav");
  });

  it("shows why a practice copy failed", async () => {
    const { engine } = await openTwo();
    engine.render.mockRejectedValueOnce(new Error("Out of memory"));
    await choose("Speed", "90%");
    fireEvent.click(screen.getByRole("button", { name: "Make 90% copy" }));
    await waitFor(() => {
      expect(part("[data-mix-state]").textContent).toBe("Out of memory");
    });
  });

  it("makes no copy while a song is missing its times", async () => {
    const { engine, controller } = await openSongs(
      [storedSong("A"), { ...storedSong("B"), end: "later" }],
      [120, 120],
    );
    await choose("Speed", "80%");
    expect(screen.getByRole<HTMLButtonElement>("button", { name: "Make 80% copy" }).disabled).toBe(
      true,
    );
    await controller.output.makePracticeCopy();
    expect(engine.render).not.toHaveBeenCalled();
  });
});
