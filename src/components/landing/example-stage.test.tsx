// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, type MockInstance, vi } from "vitest";
import { ExampleStage } from "./example-stage";
import type { Medley } from "./medley-data";

const NBSP = String.fromCharCode(160);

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
    silent,
  ],
  transitions: [{ at: 50, type: "fade", fade_out: 4, fade_in: 2 }],
};

// The stage starts 1000 px down the page and scrolls for 3000 - 768 (window height) = 2232 px.
const TOP = 1000;
const LENGTH = 3000 - 768;

let queue: FrameRequestCallback[] = [];
let resized: () => void = () => undefined;
type Near = (entries: readonly { isIntersecting: boolean }[]) => void;
let near: Near | null = null;
let reduced = false;
let playSpy: MockInstance<HTMLMediaElement["play"]>;

function runFrames(count = 1): void {
  for (let i = 0; i < count; i++) {
    const due = queue;
    queue = [];
    for (const callback of due) callback(0);
  }
}

const part = (name: string): HTMLElement => {
  const node = document.querySelector(`[data-stage="${name}"]`);
  if (!(node instanceof HTMLElement)) throw new Error(`no ${name}`);
  return node;
};
const clock = (): string | null => part("clock").textContent;
const playhead = (): string => part("playhead").style.transform;
const play = () => screen.getByRole("button", { name: /example medley/ });
const lit = (): number => document.querySelectorAll("[data-on=true]").length;

function scrollTo(progress: number, frames = 1): void {
  Object.defineProperty(window, "scrollY", { value: TOP + progress * LENGTH, configurable: true });
  act(() => {
    runFrames(frames);
  });
}

function setWidth(width: number): void {
  Object.defineProperty(part("map"), "clientWidth", { value: width, configurable: true });
}

async function open(medley: Medley = data): Promise<void> {
  vi.stubGlobal("fetch", () => Promise.resolve(Response.json(medley)));
  render(<ExampleStage />);
  const section = document.getElementById("mix");
  if (section === null) throw new Error("no stage");
  setWidth(1000);
  Object.defineProperty(part("map"), "clientHeight", { value: 300 });
  Object.defineProperty(section, "offsetHeight", { value: 3000 });
  vi.spyOn(section, "getBoundingClientRect").mockReturnValue(new DOMRect(0, TOP, 1000, 3000));
  await waitFor(() => {
    expect(document.querySelectorAll("svg path").length).toBeGreaterThan(0);
  });
}

beforeEach(() => {
  queue = [];
  reduced = false;
  Object.defineProperty(window, "scrollY", { value: 0, configurable: true });
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => queue.push(callback));
  vi.stubGlobal("cancelAnimationFrame", () => undefined);
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: reduced && query.includes("reduce"),
  }));
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(callback: () => void) {
        resized = callback;
      }
      observe = vi.fn();
      disconnect = vi.fn();
    },
  );
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      constructor(callback: Near) {
        near = callback;
      }
      observe = vi.fn();
      disconnect = vi.fn();
    },
  );
  playSpy = vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("example stage drawing", () => {
  it("reads before its data arrives, starting at the first song", () => {
    vi.stubGlobal("fetch", () => new Promise(() => undefined));
    render(<ExampleStage />);
    expect(screen.getByRole("heading", { name: "An example medley" })).toBeTruthy();
    expect(screen.getByText("Funkorama")).toBeTruthy();
    expect(play().textContent).toBe("Play the example");
  });

  it("draws each heard song's waveform, gain line and label", async () => {
    await open();
    expect(document.querySelectorAll("svg path")).toHaveLength(6);
    const labels = [...part("map").querySelectorAll(":scope > span.font-mono")];
    expect(labels.map((label) => label.textContent)).toEqual(["1 One", "2 Two"]);
  });

  it("lists the heard songs in a table for screen readers", async () => {
    await open();
    const rows = screen.getAllByRole("row").slice(1);
    expect(
      rows.map((row) => [...row.querySelectorAll("td")].map((cell) => cell.textContent)),
    ).toEqual([
      ["One", "0:00 to 0:50", "0:00 to 0:50"],
      ["Two", "0:03 to 0:53", "0:50 to 1:40"],
    ]);
  });

  it("starts at the first song with the total length", async () => {
    await open();
    expect(clock()).toBe("0:00");
    expect(screen.getByText("1:40")).toBeTruthy();
    expect(await screen.findByText("One", { selector: "p" })).toBeTruthy();
    expect(screen.getByText(/^Plays 0:00 to 0:50/).textContent).toBe(
      `Plays 0:00 to 0:50 of the original at 102${NBSP}BPM.`,
    );
    expect(lit()).toBe(1);
    expect(playhead()).toBe("translate3d(0px, 0, 0)");
  });

  it("keeps the first song's caption when the data can't be loaded", async () => {
    const report = vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.stubGlobal("fetch", () => Promise.resolve(new Response("nope", { status: 500 })));
    render(<ExampleStage />);
    await waitFor(() => {
      expect(report).toHaveBeenCalled();
    });
    expect(screen.getByText("Funkorama")).toBeTruthy();
  });
});

describe("example stage scrolling", () => {
  it("follows the scroll to the change of song", async () => {
    await open();
    scrollTo(0.495);
    expect(clock()).toBe("0:50");
    expect(screen.getByText("Crossfade into Two")).toBeTruthy();
    expect(lit()).toBe(2);
    expect(
      Number(document.querySelector("[data-stage=played]")?.getAttribute("width")),
    ).toBeCloseTo(600, -1);
  });

  it("eases the playhead toward a far scroll position", async () => {
    await open();
    scrollTo(0.49);
    scrollTo(1);
    expect(clock()).not.toBe("1:40");
    scrollTo(1, 80);
    expect(clock()).toBe("1:40");
  });

  it("jumps straight there for visitors who asked for reduced motion", async () => {
    reduced = true;
    await open();
    scrollTo(0.49);
    scrollTo(1);
    expect(clock()).toBe("1:40");
  });

  it("does nothing while the stage is off screen", async () => {
    await open();
    scrollTo(0.495);
    scrollTo(3);
    scrollTo(-2);
    expect(clock()).toBe("0:50");
  });

  it("keeps the playhead in place when the layout changes", async () => {
    await open();
    scrollTo(0.495);
    setWidth(600);
    resized();
    expect(Number.parseFloat(playhead().replace("translate3d(", ""))).toBeCloseTo(300, -1);
  });
});

describe("example stage audio", () => {
  const audio = (): HTMLAudioElement => {
    const node = document.querySelector("audio");
    if (node === null) throw new Error("no audio");
    return node;
  };

  async function clickPlay(): Promise<void> {
    fireEvent.click(play());
    vi.spyOn(audio(), "paused", "get").mockReturnValue(false);
    fireEvent.play(audio());
    await act(() => Promise.resolve());
  }

  it("shows loading while the music buffers, then Pause", async () => {
    await open();
    await clickPlay();
    expect(play().getAttribute("aria-label")).toBe("Loading the example medley");
    expect(play().getAttribute("aria-busy")).toBe("true");
    fireEvent.playing(audio());
    expect(play().textContent).toBe("Pause");
    expect(play().getAttribute("aria-busy")).toBe("false");
    fireEvent.waiting(audio());
    expect(play().textContent).toBe("Loading…");
  });

  it("plays from where the scroll left the mix and follows the music", async () => {
    await open();
    const seek = vi.spyOn(HTMLMediaElement.prototype, "currentTime", "set");
    scrollTo(0.49);
    fireEvent.click(play());
    expect(seek.mock.calls[0]?.[0]).toBeCloseTo(50, 0);
    vi.spyOn(audio(), "paused", "get").mockReturnValue(false);
    vi.spyOn(HTMLMediaElement.prototype, "currentTime", "get").mockReturnValue(75);
    scrollTo(0.1);
    expect(clock()).toBe("1:15");
  });

  it("goes back to the play button when the browser refuses to play", async () => {
    await open();
    playSpy.mockRejectedValueOnce(new Error("NotAllowedError"));
    fireEvent.click(play());
    await act(() => Promise.resolve());
    expect(play().textContent).toBe("Play the example");
    expect(play().getAttribute("aria-busy")).toBe("false");
  });

  it("pauses on a second click", async () => {
    await open();
    await clickPlay();
    const pause = vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => undefined);
    fireEvent.click(play());
    expect(pause).toHaveBeenCalledOnce();
  });

  it("starts buffering the example only once the stage comes near the screen", async () => {
    await open();
    expect(audio().preload).toBe("metadata");
    near?.([{ isIntersecting: false }]);
    expect(audio().preload).toBe("metadata");
    near?.([{ isIntersecting: true }]);
    expect(audio().preload).toBe("auto");
  });
});
