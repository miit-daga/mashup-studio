// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, type Mock, vi } from "vitest";
import type { Engine } from "../boundary/engine-client";
import { reportError } from "../boundary/log";
import { deleteSongFile } from "../boundary/store";
import { find } from "./dom";
import { rect } from "./test-support/page";
import { button, inCard, openStudio, rendered, storedSong } from "./test-support/studio-page";

vi.mock("../boundary/decode");
vi.mock("../boundary/helper");
vi.mock("../boundary/log");
vi.mock("../boundary/store");

const text = (selector: string): string | null => find(document, selector, HTMLElement).textContent;
const link = (selector: string): HTMLAnchorElement => find(document, selector, HTMLAnchorElement);

/** Opens the studio with `count` stored songs and waits until they are planned. */
async function openPlanned(count = 2) {
  const opened = openStudio(
    Array.from({ length: count }, (_, i) => storedSong(`Song ${String(i + 1)}`)),
  );
  await vi.waitFor(() => {
    expect(opened.keys.every((key) => opened.studio.ready(key))).toBe(true);
  });
  await vi.advanceTimersByTimeAsync(250);
  return opened;
}

/** Holds the next render until the test finishes it; reports the progress callback it got. */
function heldRender(engine: { render: Mock<Engine["render"]> }) {
  const held: { progress: (fraction: number, message: string) => void; finish: () => void } = {
    progress: () => undefined,
    finish: () => undefined,
  };
  engine.render.mockImplementationOnce(
    (project, _preview, onProgress) =>
      new Promise((resolve) => {
        held.progress = onProgress ?? held.progress;
        held.finish = () => {
          resolve(rendered(project));
        };
      }),
  );
  return held;
}

function editStart(index: number, value: string): void {
  const start = inCard(index, ".in-start", HTMLInputElement);
  start.value = value;
  start.dispatchEvent(new Event("input"));
}

async function renderMix(): Promise<void> {
  button("#btn-render").click();
  await vi.advanceTimersByTimeAsync(0);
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

describe("App planning", () => {
  it("plans once, a moment after the last edit", async () => {
    const { engine } = await openPlanned();
    engine.plan.mockClear();
    editStart(0, "0:05");
    await vi.advanceTimersByTimeAsync(200);
    editStart(0, "0:06");
    await vi.advanceTimersByTimeAsync(249);
    expect(engine.plan).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(engine.plan).toHaveBeenCalledTimes(1);
    expect(engine.plan.mock.calls[0]?.[0].songs[0]?.start).toBe(6);
  });

  it("shows the planned mix and offers a render", async () => {
    await openPlanned();
    expect(document.querySelectorAll("#overview .ov-block")).toHaveLength(2);
    expect(button("#btn-render").disabled).toBe(false);
    expect(text("#mix-state")).toBe("Not rendered yet");
    expect(find(document, "#notice", HTMLElement).hidden).toBe(true);
    expect(inCard(0, ".f-section", HTMLElement).textContent).not.toBe("");
  });

  it.each([
    ["a song has no audio", [storedSong("A"), {}], "Song 2 has no audio yet."],
    [
      "a time is not a time",
      [{ ...storedSong("A"), end: "later" }],
      "Song 1 needs a start and an end time.",
    ],
  ])("says what is missing when %s", async (_label, rows, problem) => {
    const { engine } = openStudio(rows);
    await vi.waitFor(() => {
      expect(engine.load).toHaveBeenCalled();
    });
    await vi.advanceTimersByTimeAsync(250);
    expect(engine.plan).not.toHaveBeenCalled();
    expect(text("#notice")).toBe(problem);
    expect(find(document, "#notice", HTMLElement).hidden).toBe(false);
    expect(text("#overview .ov-empty")).toBe(problem);
  });

  it.each([
    [new Error("Song 1 is too short to keep."), "Song 1 is too short to keep."],
    ["odd", "Could not plan the mix."],
  ])("shows why the engine could not plan (%s)", async (error, message) => {
    const { engine } = openStudio([storedSong("A")]);
    engine.plan.mockRejectedValue(error);
    await vi.waitFor(() => {
      expect(engine.load).toHaveBeenCalled();
    });
    await vi.advanceTimersByTimeAsync(250);
    expect(text("#notice")).toBe(message);
    expect(button("#btn-render").disabled).toBe(true);
  });
});

describe("App settings", () => {
  it("saves a changed setting and plans with it", async () => {
    const { studio, engine } = await openPlanned();
    engine.plan.mockClear();
    const snap = find(document, "#s-snap", HTMLSelectElement);
    snap.value = "beat";
    snap.dispatchEvent(new Event("change"));
    expect(studio.saved.settings.snap).toBe("beat");
    await vi.advanceTimersByTimeAsync(250);
    expect(engine.plan.mock.calls[0]?.[0].settings.snap).toBe("beat");
  });
});

describe("App rendering", () => {
  it("shows progress, then offers the downloads", async () => {
    const { engine } = await openPlanned();
    const held = heldRender(engine);
    await renderMix();
    expect(engine.render).toHaveBeenCalledWith(expect.anything(), null, expect.any(Function));
    expect(text("#mix-state")).toBe("Starting… 0%");
    held.progress(0.5, "Mixing");
    expect(text("#mix-state")).toBe("Mixing… 50%");
    expect(button("#btn-render").disabled).toBe(true);
    held.finish();
    await vi.advanceTimersByTimeAsync(0);
    expect(text("#mix-state")).toBe("");
    expect(link("#dl-mp3").hidden).toBe(false);
    expect(link("#dl-mp3").href).toMatch(/^blob:/);
    expect(link("#dl-wav").download).toBe("medley.wav");
    expect(button("#btn-play-mix").disabled).toBe(false);
  });
});

describe("App after a render", () => {
  it("plays the mix it rendered", async () => {
    const { frames } = await openPlanned();
    await renderMix();
    const play = button("#btn-play-mix");
    play.click();
    frames.run();
    expect(play.classList.contains("playing")).toBe(true);
    expect(play.getAttribute("aria-label")).toBe("Pause mix");
    play.click();
    frames.run();
    expect(play.getAttribute("aria-label")).toBe("Play mix");
  });

  it("jumps to the clicked point of the overview", async () => {
    const { frames } = await openPlanned();
    await renderMix();
    const overview = find(document, "#overview", HTMLElement);
    vi.spyOn(overview, "getBoundingClientRect").mockReturnValue(rect(100, 800));
    overview.dispatchEvent(new MouseEvent("click", { clientX: 500 }));
    frames.run();
    // Half way along a 30 s render.
    expect(text("#mix-time")).toBe("0:15 / 0:30");
    expect(button("#btn-play-mix").classList.contains("playing")).toBe(true);
  });

  it("does not seek a mix that has not been rendered", async () => {
    const { frames } = await openPlanned();
    const overview = find(document, "#overview", HTMLElement);
    overview.dispatchEvent(new MouseEvent("click", { clientX: 500 }));
    frames.run();
    expect(text("#mix-time")).toMatch(/^0:00 \//);
    expect(button("#btn-play-mix").classList.contains("playing")).toBe(false);
  });

  it("says when the songs changed since the render", async () => {
    await openPlanned();
    await renderMix();
    editStart(0, "0:06");
    expect(text("#mix-state")).toBe("Changed since the last render");
    expect(text("#btn-render")).toBe("Render again");
    expect(link("#dl-mp3").hidden).toBe(true);
  });

  it("lets go of the previous render's files", async () => {
    const revoke = vi.spyOn(URL, "revokeObjectURL");
    await openPlanned();
    await renderMix();
    const old = [link("#dl-wav").href, link("#dl-mp3").href];
    await renderMix();
    expect(revoke).toHaveBeenCalledWith(old[0]);
    expect(revoke).toHaveBeenCalledWith(old[1]);
  });

  it("offers only the WAV when there is no MP3", async () => {
    const { engine } = await openPlanned();
    engine.render.mockImplementationOnce((project) => Promise.resolve(rendered(project, null)));
    await renderMix();
    expect(link("#dl-mp3").hidden).toBe(true);
    expect(link("#dl-wav").hidden).toBe(false);
  });

  it.each([
    [new Error("Out of memory"), "Out of memory"],
    ["odd", "Render failed."],
  ])("shows a failed render (%s)", async (error, message) => {
    const { engine } = await openPlanned();
    engine.render.mockRejectedValueOnce(error);
    await renderMix();
    expect(text("#mix-state")).toBe(message);
    expect(find(document, "#mix-state", HTMLElement).classList.contains("error")).toBe(true);
    expect(reportError).toHaveBeenCalledWith("render", error);
    expect(button("#btn-render").disabled).toBe(false);
  });

  it("does not render while a song is missing", async () => {
    const { engine } = openStudio([storedSong("A"), {}]);
    await vi.advanceTimersByTimeAsync(250);
    button("#btn-render").dispatchEvent(new MouseEvent("click"));
    await vi.advanceTimersByTimeAsync(0);
    expect(engine.render).not.toHaveBeenCalled();
  });
});

describe("App transition preview", () => {
  const preview = (): HTMLButtonElement =>
    find(document, "#songs .trans .act-preview", HTMLButtonElement);

  it("renders and plays the window around the transition", async () => {
    const play = vi.spyOn(HTMLMediaElement.prototype, "play");
    const { engine } = await openPlanned();
    const held = heldRender(engine);
    preview().click();
    await vi.advanceTimersByTimeAsync(0);
    expect(engine.render).toHaveBeenCalledWith(expect.anything(), 0);
    expect(preview().disabled).toBe(true);
    held.finish();
    await vi.advanceTimersByTimeAsync(0);
    expect(play).toHaveBeenCalledTimes(1);
    expect(preview().disabled).toBe(false);
  });

  it.each([
    [new Error("Song 2 is too short"), "Song 2 is too short"],
    ["odd", "Preview failed."],
  ])("shows a failed preview (%s)", async (error, message) => {
    const { engine } = await openPlanned();
    engine.render.mockRejectedValueOnce(error);
    preview().click();
    await vi.advanceTimersByTimeAsync(0);
    expect(text(".toast")).toBe(message);
    expect(preview().disabled).toBe(false);
  });

  it("ignores a second preview while one renders", async () => {
    const { engine } = await openPlanned();
    heldRender(engine);
    preview().click();
    await vi.advanceTimersByTimeAsync(0);
    preview().dispatchEvent(new MouseEvent("click"));
    await vi.advanceTimersByTimeAsync(0);
    expect(engine.render).toHaveBeenCalledTimes(1);
  });
});

describe("App start over", () => {
  it("asks for a second click, then forgets every song and reloads", async () => {
    const reload = vi.spyOn(location, "reload").mockImplementation(() => undefined);
    const { keys } = await openPlanned();
    const reset = button("#btn-reset");
    reset.click();
    expect(reset.textContent).toBe("Click again to remove all songs");
    expect(reset.classList.contains("confirm")).toBe(true);
    expect(reload).not.toHaveBeenCalled();
    reset.click();
    expect(deleteSongFile).toHaveBeenCalledWith(keys[0]);
    expect(deleteSongFile).toHaveBeenCalledWith(keys[1]);
    expect(localStorage.getItem("mashup-studio-v3")).toBeNull();
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("calms down again after four seconds", async () => {
    await openPlanned();
    const reset = button("#btn-reset");
    reset.click();
    await vi.advanceTimersByTimeAsync(4000);
    expect(reset.textContent).toBe("Start over");
    expect(reset.classList.contains("confirm")).toBe(false);
    expect(deleteSongFile).not.toHaveBeenCalled();
  });
});
