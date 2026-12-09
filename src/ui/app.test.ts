// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { helperAvailable } from "../boundary/helper";
import { loadSaved } from "../boundary/saved-state";
import { deleteSongFile, saveSongFile } from "../boundary/store";
import { find } from "./dom";
import { rect } from "./test-support/page";
import { button, cards, inCard, openStudio, storedSong } from "./test-support/studio-page";

vi.mock("../boundary/decode");
vi.mock("../boundary/helper");
vi.mock("../boundary/log");
vi.mock("../boundary/store");

const titles = (): (string | null)[] =>
  cards().map((card) => find(card, ".song-title", HTMLElement).textContent);

async function openReady(count: number) {
  const studio = openStudio(
    Array.from({ length: count }, (_, i) => storedSong(`Song ${String(i + 1)}`)),
  );
  await vi.waitFor(() => {
    expect(studio.keys.every((key) => studio.studio.ready(key))).toBe(true);
  });
  return studio;
}

function fire(target: HTMLElement, type: string, value: string): void {
  Object.assign(target, { value });
  target.dispatchEvent(new Event(type));
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
});

afterEach(() => {
  vi.useRealTimers();
  vi.resetAllMocks();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("App song list", () => {
  it("shows a card per song with a transition between each pair", () => {
    openStudio([{}, {}, {}]);
    expect(cards()).toHaveLength(3);
    expect(document.querySelectorAll("#songs .trans")).toHaveLength(2);
    expect(titles()).toEqual(["Add a song", "Add a song", "Add a song"]);
  });

  it("brings back the songs stored in this browser", async () => {
    const { engine } = await openReady(2);
    expect(engine.load).toHaveBeenCalledTimes(2);
    expect(titles()).toEqual(["Song 1", "Song 2"]);
    expect(inCard(0, ".song-body", HTMLElement).hidden).toBe(false);
  });

  it("adds an empty song at the end and saves the list", () => {
    openStudio([{}, {}]);
    button("#btn-add").click();
    expect(cards()).toHaveLength(3);
    expect(loadSaved().rows).toHaveLength(3);
  });

  it("moves a song down", async () => {
    const { studio, keys } = await openReady(3);
    inCard(0, ".act-down", HTMLButtonElement).click();
    expect(studio.saved.rows.map((row) => row.key)).toEqual([keys[1], keys[0], keys[2]]);
    expect(titles()).toEqual(["Song 2", "Song 1", "Song 3"]);
  });

  it("removes a song and forgets its audio", async () => {
    const { studio, engine, keys } = await openReady(3);
    inCard(1, ".act-remove", HTMLButtonElement).click();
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
    const { studio } = openStudio([{}, {}, {}, {}], transitions);
    inCard(index, ".act-remove", HTMLButtonElement).click();
    expect(studio.saved.transitions.map((t) => t.type)).toEqual(kept);
  });

  it("leaves one empty song after removing the last one", () => {
    const { studio, keys } = openStudio([{}]);
    inCard(0, ".act-remove", HTMLButtonElement).click();
    expect(cards()).toHaveLength(1);
    expect(studio.saved.rows[0]?.key).not.toBe(keys[0]);
  });

  it("saves an edited time", () => {
    const { studio } = openStudio([{}, {}]);
    fire(inCard(1, ".in-start", HTMLInputElement), "input", "0:42");
    expect(studio.saved.rows[1]?.start).toBe("0:42");
    expect(loadSaved().rows[1]?.start).toBe("0:42");
  });

  it("loads a chosen file into its song", async () => {
    const { studio, keys } = openStudio([{}, {}]);
    const picker = inCard(1, ".in-file", HTMLInputElement);
    Object.defineProperty(picker, "files", { value: [new File(["RIFF"], "Tune.wav")] });
    picker.dispatchEvent(new Event("change"));
    await vi.waitFor(() => {
      expect(titles()[1]).toBe("Tune");
    });
    expect(saveSongFile).toHaveBeenCalledWith(keys[1], expect.any(File));
    expect(studio.saved.rows[1]?.source).toBe("file");
  });

  it("asks for the helper when a YouTube link is used without it", async () => {
    vi.mocked(helperAvailable).mockResolvedValue(false);
    openStudio([{}, {}]);
    inCard(0, ".in-url", HTMLInputElement).value = "https://youtu.be/abcdefghijk";
    inCard(0, ".act-fetch", HTMLButtonElement).click();
    await vi.waitFor(() => {
      expect(titles()[0]).toMatch(/^The YouTube helper isn't running/);
    });
    expect(inCard(0, ".yt", HTMLElement).classList.contains("off")).toBe(true);
  });

  it("checks for the helper on start once it has been used", async () => {
    vi.mocked(helperAvailable).mockResolvedValue(true);
    openStudio([{}], [], true);
    await vi.waitFor(() => {
      expect(inCard(0, ".yt", HTMLElement).classList.contains("off")).toBe(false);
    });
  });

  it("does not contact the helper on start for someone who never used it", () => {
    openStudio([{}]);
    expect(helperAvailable).not.toHaveBeenCalled();
  });
});

describe("App waveform", () => {
  async function openWave() {
    const opened = await openReady(2);
    const canvas = inCard(0, ".wave", HTMLCanvasElement);
    // 40 s song over 400 px: the handles at 0:04 and 0:20 sit at x = 40 and 200.
    vi.spyOn(canvas, "getBoundingClientRect").mockReturnValue(rect(0, 400));
    vi.spyOn(canvas, "setPointerCapture").mockImplementation(() => undefined);
    const pointer = (type: string, clientX: number): void => {
      canvas.dispatchEvent(new PointerEvent(type, { clientX, pointerId: 1 }));
    };
    return { ...opened, pointer };
  }

  it("moves the start while its handle is dragged and replans when it is let go", async () => {
    const { studio, engine, pointer } = await openWave();
    await vi.advanceTimersByTimeAsync(250);
    engine.plan.mockClear();
    pointer("pointerdown", 40);
    pointer("pointermove", 80);
    expect(inCard(0, ".in-start", HTMLInputElement).value).toBe("0:08.0");
    expect(studio.saved.rows[0]?.start).toBe("0:08.0");
    pointer("pointerup", 80);
    await vi.advanceTimersByTimeAsync(250);
    expect(engine.plan).toHaveBeenCalledTimes(1);
  });

  it("moves the end with its own handle", async () => {
    const { pointer } = await openWave();
    pointer("pointerdown", 200);
    pointer("pointermove", 300);
    expect(inCard(0, ".in-end", HTMLInputElement).value).toBe("0:30.0");
  });

  it("plays the song from a clicked point", async () => {
    const { frames, pointer } = await openWave();
    pointer("pointerdown", 120);
    pointer("pointerup", 120);
    frames.run();
    expect(inCard(0, ".act-play", HTMLButtonElement).textContent).toBe("Pause");
  });
});

describe("App section playback", () => {
  it("plays and pauses a song's section", async () => {
    const { frames } = await openReady(2);
    const play = inCard(1, ".act-play", HTMLButtonElement);
    play.click();
    frames.run();
    expect(play.textContent).toBe("Pause");
    expect(inCard(0, ".act-play", HTMLButtonElement).textContent).toBe("Play section");
    play.click();
    frames.run();
    expect(play.textContent).toBe("Play section");
  });

  it("stops at the end of the section", async () => {
    const { frames } = await openReady(1);
    const play = inCard(0, ".act-play", HTMLButtonElement);
    play.click();
    frames.run();
    vi.spyOn(HTMLMediaElement.prototype, "currentTime", "get").mockReturnValue(25);
    frames.run();
    frames.run();
    expect(play.textContent).toBe("Play section");
  });

  it("keeps drawing while the page is open", () => {
    const { frames } = openStudio([{}]);
    frames.run();
    frames.run();
    expect(frames.pending()).toBe(1);
  });

  it("has nothing to play for a song without audio", () => {
    const { frames } = openStudio([{}]);
    inCard(0, ".act-play", HTMLButtonElement).click();
    frames.run();
    expect(inCard(0, ".act-play", HTMLButtonElement).textContent).toBe("Play section");
  });
});
