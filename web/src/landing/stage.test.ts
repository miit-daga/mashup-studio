// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, type MockInstance, vi } from "vitest";
import { find } from "../ui/dom";
import { loadPage, manualFrames } from "../ui/test-support/page";
import type { Medley } from "./medley-data";
import { runStage } from "./stage";

const data: Medley = {
  duration: 100,
  points: 5,
  songs: [
    {
      title: "One",
      on: 0,
      off: 50,
      start: 0,
      end: 50,
      bpm: 102.4,
      key: "E minor",
      amp: [0.5, 0.5, 0.2, 0, 0],
      gain: [1, 1, 0.5, 0, 0],
    },
    {
      title: "Two",
      on: 50,
      off: 100,
      start: 3,
      end: 53,
      bpm: 86,
      key: "G major",
      amp: [0, 0, 0.2, 0.6, 0.6],
      gain: [0, 0, 0.4, 1, 1],
    },
  ],
  transitions: [{ at: 50, type: "fade", fade_out: 4, fade_in: 2 }],
};

// The stage starts 1000 px down the page and scrolls for 3000 - 768 (window height) = 2232 px.
const TOP = 1000;
const LENGTH = 2232;

let frames: ReturnType<typeof manualFrames>;
let resized: () => void = () => undefined;

const stage = (): HTMLElement => find(document, "#mix", HTMLElement);
const text = (selector: string): string | null => find(stage(), selector, HTMLElement).textContent;
const style = (selector: string): string => find(stage(), selector, HTMLElement).style.transform;
/** The x and y of an element's translate3d. */
const offsets = (selector: string): number[] =>
  style(selector)
    .replace("translate3d(", "")
    .split(",")
    .map((part) => Number.parseFloat(part));
const play = (): HTMLButtonElement => find(stage(), ".play-example", HTMLButtonElement);
const lit = (): number => stage().querySelectorAll(".step-bars li.on").length;

function setWidth(width: number): void {
  Object.defineProperty(find(stage(), ".mixmap", HTMLElement), "clientWidth", {
    value: width,
    configurable: true,
  });
}

function scrollTo(progress: number, frameCount = 1): void {
  Object.defineProperty(window, "scrollY", { value: TOP + progress * LENGTH, configurable: true });
  for (let i = 0; i < frameCount; i++) frames.run();
}

function open(medley: Medley = data, run: typeof runStage = runStage): void {
  loadPage("static/index.html");
  frames = manualFrames();
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(callback: () => void) {
        resized = callback;
      }
      observe(): void {
        return undefined;
      }
    },
  );
  setWidth(1000);
  Object.defineProperty(find(stage(), ".mixmap", HTMLElement), "clientHeight", { value: 300 });
  Object.defineProperty(stage(), "offsetHeight", { value: 3000 });
  Object.defineProperty(window, "scrollY", { value: 0, configurable: true });
  vi.spyOn(stage(), "getBoundingClientRect").mockReturnValue(new DOMRect(0, TOP, 1000, 3000));
  run(stage(), medley);
}

afterEach(() => {
  vi.clearAllMocks();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("runStage drawing", () => {
  beforeEach(() => {
    open();
  });

  it("draws each song's waveform and gain line", () => {
    expect(stage().querySelectorAll(".w-dim path")).toHaveLength(2);
    expect(stage().querySelectorAll(".w-lit path")).toHaveLength(2);
    expect(stage().querySelectorAll(".g-lit path")).toHaveLength(2);
    expect(stage().querySelector(".w-dim path")?.getAttribute("d")).toMatch(/^M0\.0 /);
  });

  it("labels each song where it starts, alternating lanes", () => {
    const labels = [...stage().querySelectorAll<HTMLElement>(".mix-labels > span")];
    expect(labels.map((label) => label.textContent)).toEqual(["1 One", "2 Two"]);
    expect(labels.map((label) => label.style.left)).toEqual(["0%", "50%"]);
    expect(labels.map((label) => label.style.top)).toEqual([
      `${String((14 / 360) * 100)}%`,
      `${String((174 / 360) * 100)}%`,
    ]);
  });

  it("lists the songs in a table for screen readers", () => {
    const rows = [...stage().querySelectorAll(".mix-table tr")].map((row) =>
      [...row.querySelectorAll("td")].map((cell) => cell.textContent),
    );
    expect(rows).toEqual([
      ["One", "0:00 to 0:50", "0:00 to 0:50"],
      ["Two", "0:03 to 0:53", "0:50 to 1:40"],
    ]);
  });

  it("marks each change of song and the total length", () => {
    const switches = [...stage().querySelectorAll<HTMLElement>(".mix-switches span")];
    expect(switches.map((line) => line.style.left)).toEqual(["50%"]);
    expect(text(".total")).toBe("1:40");
  });

  it("starts at the first song", () => {
    expect(text(".clock")).toBe("0:00");
    expect(text(".step-title")).toBe("One");
    expect(text(".step-body")).toBe(
      `Plays 0:00 to 0:50 of the original at 102${String.fromCharCode(160)}BPM.`,
    );
    expect(lit()).toBe(1);
    expect(style(".playhead")).toBe("translate3d(0px, 0, 0)");
  });
});

describe("runStage scrolling", () => {
  beforeEach(() => {
    open();
  });

  it("follows the scroll to the change of song", () => {
    // 49.5% of the scroll is just past half way through the 4% to 94% window: the switch at 50 s.
    scrollTo(0.495);
    expect(text(".clock")).toBe("0:50");
    expect(text(".step-title")).toBe("Crossfade into Two");
    expect(lit()).toBe(2);
    expect(offsets(".playhead")[0]).toBeCloseTo(500, -1);
    expect(Number(find(stage(), ".played-rect", SVGRectElement).getAttribute("width"))).toBeCloseTo(
      600,
      -1,
    );
    // Song one is the louder at the half way point: gain 0.5 in the top lane.
    expect(offsets(".rider")[1]).toBe(40);
  });

  it("eases the playhead toward a far scroll position", () => {
    scrollTo(0.49);
    scrollTo(1);
    expect(text(".clock")).not.toBe("1:40");
    scrollTo(1, 80);
    expect(text(".clock")).toBe("1:40");
    expect(text(".step-title")).toBe("Two");
  });

  it("does nothing while the stage is off screen", () => {
    scrollTo(0.495);
    scrollTo(3);
    scrollTo(-2);
    expect(text(".clock")).toBe("0:50");
  });

  it("keeps the playhead in place when the layout changes", () => {
    scrollTo(0.495);
    const before = offsets(".playhead")[0] ?? 0;
    setWidth(600);
    resized();
    expect(offsets(".playhead")[0]).toBeCloseTo(before * 0.6);
  });

  it("keeps running every frame", () => {
    scrollTo(0.2, 3);
    expect(frames.pending()).toBe(1);
  });
});

describe("runStage example audio", () => {
  let playSpy: MockInstance<HTMLMediaElement["play"]>;

  beforeEach(() => {
    open();
    playSpy = vi.spyOn(HTMLMediaElement.prototype, "play");
  });

  const audioEvent = (type: string): void => {
    const audio = playSpy.mock.contexts.at(-1);
    if (!(audio instanceof HTMLMediaElement)) throw new Error("Nothing has played yet");
    audio.dispatchEvent(new Event(type));
  };

  async function clickPlay(): Promise<void> {
    play().click();
    await Promise.resolve();
  }

  it("shows that the example is loading while the music buffers", async () => {
    await clickPlay();
    expect(play().textContent).toBe("Pause");
    expect(play().getAttribute("aria-label")).toBe("Pause the example medley");
    audioEvent("waiting");
    expect(play().textContent).toBe("Loading…");
    expect(play().getAttribute("aria-busy")).toBe("true");
    audioEvent("playing");
    expect(play().textContent).toBe("Pause");
    expect(play().getAttribute("aria-busy")).toBe("false");
  });

  it("plays from where the scroll left the mix and follows the music", async () => {
    const seek = vi.spyOn(HTMLMediaElement.prototype, "currentTime", "set");
    scrollTo(0.49);
    await clickPlay();
    expect(seek.mock.calls[0]?.[0]).toBeCloseTo(50, 0);
    vi.spyOn(HTMLMediaElement.prototype, "currentTime", "get").mockReturnValue(75);
    frames.run();
    expect(text(".clock")).toBe("1:15");
  });

  it.each([
    ["the top of the page", 0, 1],
    ["the end of the mix", 1, 100],
  ])("starts from the beginning when the scroll is at %s", async (_label, progress, frameCount) => {
    const seek = vi.spyOn(HTMLMediaElement.prototype, "currentTime", "set");
    scrollTo(progress, frameCount);
    await clickPlay();
    expect(seek).not.toHaveBeenCalled();
  });

  it("goes back to the play button when the browser refuses to play", async () => {
    playSpy.mockRejectedValueOnce(new Error("NotAllowedError"));
    await clickPlay();
    await Promise.resolve();
    expect(play().textContent).toBe("Play the example");
    expect(play().getAttribute("aria-busy")).toBe("false");
  });

  it("ignores the scroll while the music plays", async () => {
    await clickPlay();
    vi.spyOn(HTMLMediaElement.prototype, "currentTime", "get").mockReturnValue(10);
    scrollTo(0.49, 3);
    expect(text(".clock")).toBe("0:10");
  });

  it("measures against the music while it plays", async () => {
    await clickPlay();
    vi.spyOn(HTMLMediaElement.prototype, "currentTime", "get").mockReturnValue(25);
    resized();
    expect(style(".playhead")).toBe("translate3d(250px, 0, 0)");
  });

  it("pauses on a second click and stops following the music", async () => {
    await clickPlay();
    play().click();
    expect(play().textContent).toBe("Play the example");
    expect(play().getAttribute("aria-label")).toBe("Play the example medley");
    vi.spyOn(HTMLMediaElement.prototype, "currentTime", "get").mockReturnValue(75);
    frames.run();
    expect(text(".clock")).toBe("0:00");
  });
});

describe("runStage audio warm-up", () => {
  it("starts buffering the example only once the stage comes near the screen", () => {
    let report: ((entries: readonly { isIntersecting: boolean }[]) => void) | undefined;
    const disconnect = vi.fn();
    vi.stubGlobal(
      "IntersectionObserver",
      class {
        constructor(callback: (entries: readonly { isIntersecting: boolean }[]) => void) {
          report = callback;
        }
        observe(): void {
          return undefined;
        }
        disconnect = disconnect;
      },
    );
    const preload = vi.spyOn(HTMLMediaElement.prototype, "preload", "set");
    open();
    expect(preload.mock.calls).toEqual([["metadata"]]);
    report?.([{ isIntersecting: false }]);
    expect(preload).toHaveBeenCalledTimes(1);
    report?.([{ isIntersecting: true }]);
    expect(preload.mock.calls.at(-1)).toEqual(["auto"]);
    expect(disconnect).toHaveBeenCalledOnce();
  });
});

describe("runStage edge cases", () => {
  it("skips a song that is never heard", () => {
    const silent = {
      title: "Silent",
      on: 0,
      off: 50,
      start: 0,
      end: 50,
      bpm: 100,
      key: "C major",
      amp: [0, 0, 0, 0, 0],
      gain: [0, 0, 0, 0, 0],
    };
    open({ ...data, songs: [...data.songs, silent] });
    expect(stage().querySelectorAll(".w-dim path")).toHaveLength(2);
    expect(stage().querySelectorAll(".mix-table tr")).toHaveLength(2);
  });

  it("jumps straight to the scroll position for visitors who asked for reduced motion", async () => {
    vi.resetModules();
    vi.stubGlobal("matchMedia", (query: string) => ({ matches: query.includes("reduce") }));
    const reduced = await import("./stage");
    open(data, reduced.runStage);
    scrollTo(0.49);
    scrollTo(1);
    expect(text(".clock")).toBe("1:40");
  });
});
