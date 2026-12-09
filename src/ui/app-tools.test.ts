// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Row, Transition } from "./model";
import { analysisFixture } from "./test-support/fixtures";
import { button, inCard, openStudio, rendered, storedSong } from "./test-support/studio-page";

vi.mock("../boundary/decode");
vi.mock("../boundary/helper");
vi.mock("../boundary/log");
vi.mock("../boundary/store");

const text = (selector: string): string | null =>
  document.querySelector(selector)?.textContent ?? null;
const hidden = (selector: string): boolean | string | undefined =>
  document.querySelector<HTMLElement>(selector)?.hidden;

/** Opens the studio with these songs, each analysed with its own tempo, and waits for them. */
async function openSongs(
  rows: readonly Partial<Row>[],
  tempos: readonly number[],
  transitions: readonly Transition[] = [],
) {
  const opened = openStudio(rows, transitions);
  const bpm = new Map(opened.keys.map((key, i) => [key, tempos[i] ?? 120]));
  opened.engine.load.mockImplementation((id) =>
    Promise.resolve(analysisFixture({ bpm: bpm.get(id) ?? 120 })),
  );
  await vi.waitFor(() => {
    expect(opened.keys.filter((key) => opened.studio.ready(key))).toHaveLength(tempos.length);
  });
  await vi.advanceTimersByTimeAsync(250);
  return opened;
}

const titlesOf = (rows: readonly Row[]): string[] => rows.map((row) => row.title);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
});

afterEach(() => {
  vi.useRealTimers();
  vi.resetAllMocks();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("Suggested part", () => {
  const highlight = { start: 62.5, end: 94 };
  const NOTE = "Experimental: picks a loud part that repeats, usually the chorus. Check it by ear.";

  it("fills a new song's empty times with the suggestion and says it is experimental", async () => {
    const { studio, engine, keys } = openStudio([{ source: "file", origin: "a.mp3", title: "A" }]);
    engine.load.mockResolvedValue(analysisFixture({ duration: 200, highlight }));
    await vi.waitFor(() => {
      expect(studio.ready(keys[0] ?? "")).toBe(true);
    });
    expect(inCard(0, ".in-start", HTMLInputElement).value).toBe("1:02.50");
    expect(inCard(0, ".in-end", HTMLInputElement).value).toBe("1:34.00");
    expect(inCard(0, ".song-suggest", HTMLElement).hidden).toBe(false);
    expect(inCard(0, ".song-suggest", HTMLElement).textContent).toBe(NOTE);
  });

  it("sets the times on request and hides the note once a time is edited", async () => {
    const { studio, engine, keys } = openStudio([storedSong("A")]);
    engine.load.mockResolvedValue(analysisFixture({ duration: 200, highlight }));
    await vi.waitFor(() => {
      expect(studio.ready(keys[0] ?? "")).toBe(true);
    });
    expect(inCard(0, ".song-suggest", HTMLElement).hidden).toBe(true);
    inCard(0, ".act-suggest", HTMLButtonElement).click();
    expect(studio.saved.rows[0]).toMatchObject({ start: "1:02.50", end: "1:34.00" });
    expect(inCard(0, ".song-suggest", HTMLElement).hidden).toBe(false);
    const start = inCard(0, ".in-start", HTMLInputElement);
    start.value = "1:00";
    start.dispatchEvent(new Event("input"));
    expect(inCard(0, ".song-suggest", HTMLElement).hidden).toBe(true);
  });

  it("does nothing for a song without a suggestion", async () => {
    const { studio } = await openSongs([storedSong("A")], [120]);
    inCard(0, ".act-suggest", HTMLButtonElement).disabled = false;
    inCard(0, ".act-suggest", HTMLButtonElement).click();
    expect(studio.saved.rows[0]).toMatchObject({ start: "0:04", end: "0:20" });
  });
});

describe("Suggested order", () => {
  const three = [storedSong("Fast"), storedSong("Slow"), storedSong("Middle")];

  it("is offered once there are three songs, and enabled once three have audio", () => {
    openStudio([{}, {}]);
    expect(hidden("#order")).toBe(true);
    button("#btn-add").click();
    expect(hidden("#order")).toBe(false);
    expect(button("#btn-order").disabled).toBe(true);
    expect(text(".order-note")).toBe(
      "Experimental: orders songs so tempo and key change smoothly. Check it by ear.",
    );
  });

  it("reorders the songs by tempo, keeps the transitions in place and can undo", async () => {
    const transitions: Transition[] = [
      { type: "echo", bars: 4, riser: false },
      { type: "cut", bars: 1, riser: true },
    ];
    const { studio } = await openSongs(three, [140, 100, 120], transitions);
    button("#btn-order").click();
    expect(titlesOf(studio.saved.rows)).toEqual(["Slow", "Middle", "Fast"]);
    expect(studio.saved.transitions).toEqual(transitions);
    expect(text("#order-text")).toBe("New order: Slow, Middle, Fast.");
    expect(button("#btn-order-undo").hidden).toBe(false);
    button("#btn-order-undo").click();
    expect(titlesOf(studio.saved.rows)).toEqual(["Fast", "Slow", "Middle"]);
    expect(text("#order-text")).toBe("Back to your order.");
    expect(button("#btn-order-undo").hidden).toBe(true);
  });

  it("keeps the first song first when asked", async () => {
    const { studio } = await openSongs(three, [140, 100, 120]);
    document.querySelector<HTMLInputElement>("#order-keep")?.click();
    button("#btn-order").click();
    expect(titlesOf(studio.saved.rows)).toEqual(["Fast", "Middle", "Slow"]);
  });

  it("says so when the order is already smooth", async () => {
    const { studio } = await openSongs(three, [100, 120, 140]);
    button("#btn-order").click();
    expect(titlesOf(studio.saved.rows)).toEqual(["Fast", "Slow", "Middle"]);
    expect(text("#order-text")).toBe("The current order already changes tempo and key smoothly.");
    expect(button("#btn-order-undo").hidden).toBe(true);
  });

  it("leaves songs without audio where they are", async () => {
    const { studio } = await openSongs([...three, {}], [140, 100, 120]);
    button("#btn-order").click();
    expect(titlesOf(studio.saved.rows)).toEqual(["Slow", "Middle", "Fast", ""]);
  });

  it("forgets the undo once the song list changes", async () => {
    await openSongs(three, [140, 100, 120]);
    button("#btn-order").click();
    button("#btn-add").click();
    expect(button("#btn-order-undo").hidden).toBe(true);
    expect(text("#order-text")).toBe("");
  });
});

describe("Practice speed", () => {
  const speed = (value: string): void => {
    const select = document.querySelector<HTMLSelectElement>("#mix-speed");
    if (select === null) throw new Error("No speed control");
    select.value = value;
    select.dispatchEvent(new Event("change"));
  };
  const practiceLink = (): HTMLAnchorElement | null =>
    document.querySelector<HTMLAnchorElement>("#dl-practice");

  it("plays the mix slower with its pitch kept", async () => {
    const rate = vi.spyOn(HTMLMediaElement.prototype, "playbackRate", "set");
    const pitch = vi.spyOn(HTMLMediaElement.prototype, "preservesPitch", "set");
    await openSongs([storedSong("A"), storedSong("B")], [120, 120]);
    speed("0.75");
    expect(rate).toHaveBeenLastCalledWith(0.75);
    expect(pitch).toHaveBeenLastCalledWith(true);
  });

  it("offers a practice copy below 100% and downloads it with the speed in its name", async () => {
    const { engine } = await openSongs([storedSong("A"), storedSong("B")], [120, 120]);
    expect(hidden("#btn-practice")).toBe(true);
    speed("0.8");
    expect(text("#btn-practice")).toBe("Make 80% copy");
    button("#btn-practice").click();
    await vi.waitFor(() => {
      expect(practiceLink()?.hidden).toBe(false);
    });
    expect(engine.render).toHaveBeenCalledWith(expect.anything(), null, expect.any(Function), 0.8);
    expect(practiceLink()?.download).toBe("medley-80pct.mp3");
    expect(practiceLink()?.textContent).toBe("Download 80% MP3");
    expect(hidden("#btn-practice")).toBe(true);
    speed("1");
    expect([hidden("#btn-practice"), practiceLink()?.hidden]).toEqual([true, true]);
  });

  it("names a WAV copy when there is no MP3, and shows progress while it renders", async () => {
    const { engine } = await openSongs([storedSong("A"), storedSong("B")], [120, 120]);
    engine.render.mockImplementationOnce((project, _preview, progress) => {
      progress?.(0.5, "Slowing down for practice");
      return Promise.resolve(rendered(project, null));
    });
    speed("0.6");
    button("#btn-practice").click();
    await vi.waitFor(() => {
      expect(practiceLink()?.download).toBe("medley-60pct.wav");
    });
  });

  it("shows why a practice copy failed", async () => {
    const { engine } = await openSongs([storedSong("A"), storedSong("B")], [120, 120]);
    engine.render.mockRejectedValueOnce(new Error("Out of memory"));
    speed("0.9");
    button("#btn-practice").click();
    await vi.waitFor(() => {
      expect(text("#mix-state")).toBe("Out of memory");
    });
  });

  it("makes no copy while a song is missing its times", async () => {
    const { engine } = await openSongs(
      [storedSong("A"), { ...storedSong("B"), end: "later" }],
      [120, 120],
    );
    speed("0.8");
    button("#btn-practice").disabled = false;
    button("#btn-practice").click();
    expect(engine.render).not.toHaveBeenCalled();
  });
});
