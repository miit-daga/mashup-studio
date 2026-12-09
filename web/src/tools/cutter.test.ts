// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, type MockInstance, vi } from "vitest";
import { find } from "../ui/dom";
import { Cutter } from "./cutter";
import { audioFile, fakeTools, openToolPage, pickFiles } from "./test-support/tool-page";

vi.mock("../boundary/log");

const field = (id: string) => find(document, id, HTMLInputElement);
const button = (id: string) => find(document, id, HTMLButtonElement);
const textOf = (selector: string) => find(document, selector, HTMLElement).textContent;

function type(id: string, value: string): void {
  field(id).value = value;
  field(id).dispatchEvent(new Event("input"));
}

/** Opens the cutter page with a fake engine and adds `file`; resolves once the editor shows. */
async function openWith(file = audioFile()) {
  openToolPage("static/tools/audio-cutter/index.html");
  const tools = fakeTools();
  const root = find(document, "[data-tool]", HTMLElement);
  new Cutter(root, tools.deps).start();
  pickFiles(find(root, "input[type=file]", HTMLInputElement), [file]);
  await vi.waitFor(() => {
    expect(find(document, ".cut-editor", HTMLElement).hidden).toBe(false);
  });
  return tools;
}

let urls = 0;
let play: MockInstance<() => Promise<void>>;
const revoke = vi.fn<(url: string) => void>();

beforeEach(() => {
  urls = 0;
  vi.spyOn(URL, "createObjectURL").mockImplementation(() => `blob:${String(++urls)}`);
  vi.spyOn(URL, "revokeObjectURL").mockImplementation(revoke);
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);
  play = vi.spyOn(HTMLMediaElement.prototype, "play").mockImplementation(() => Promise.resolve());
});

afterEach(() => {
  vi.restoreAllMocks();
  revoke.mockReset();
});

describe("audio cutter", () => {
  it("opens a file with the whole song selected and no fades", async () => {
    await openWith();
    expect(textOf(".cut-name")).toBe("Song.mp3");
    expect(field("#cut-start").value).toBe("0:00");
    expect(field("#cut-end").value).toBe("0:30.0");
    expect(field("#cut-fade-in").value).toBe("0");
    expect(textOf(".cut-length")).toBe("Length of the cut: 0:30.0");
    expect(textOf(".tool-status")).toBe("");
  });

  it("updates the length as times are typed, and says what is wrong", async () => {
    await openWith();
    type("#cut-start", "0:05");
    type("#cut-end", "0:20.5");
    expect(textOf(".cut-length")).toBe("Length of the cut: 0:15.5");
    type("#cut-end", "0:02");
    expect(textOf(".cut-length")).toBe("The end must come after the start.");
  });

  it("saves the cut as an MP3 named after the file", async () => {
    const { engine } = await openWith(audioFile("My Song.m4a", "audio/mp4"));
    type("#cut-start", "0:05");
    type("#cut-fade-out", "2.5");
    button("#cut-mp3").click();
    await vi.waitFor(() => {
      expect(find(document, ".tool-output a", HTMLAnchorElement).download).toBe(
        "My Song (cut).mp3",
      );
    });
    const id = engine.load.mock.calls[0]?.[0];
    expect(engine.exportAudio).toHaveBeenCalledWith(
      { kind: "cut", id, start: 5, end: 30, fadeIn: 0, fadeOut: 2.5 },
      "mp3",
      expect.any(Function),
    );
    expect(button("#cut-mp3").disabled).toBe(false);
  });

  it("saves a WAV too", async () => {
    const { engine } = await openWith();
    button("#cut-wav").click();
    await vi.waitFor(() => {
      expect(find(document, ".tool-output a", HTMLAnchorElement).download).toBe("Song (cut).wav");
    });
    expect(engine.exportAudio.mock.calls[0]?.[1]).toBe("wav");
  });

  it("does not ask the engine when the times are wrong", async () => {
    const { engine } = await openWith();
    type("#cut-start", "nope");
    button("#cut-mp3").click();
    await vi.waitFor(() => {
      expect(textOf(".tool-status")).toBe("Enter times like 1:05 or 1:05.5.");
    });
    expect(engine.exportAudio).not.toHaveBeenCalled();
  });

  it("shows the engine's message when a cut fails", async () => {
    const { engine } = await openWith();
    engine.exportAudio.mockRejectedValueOnce(new Error("That song is no longer loaded."));
    button("#cut-wav").click();
    await vi.waitFor(() => {
      expect(textOf(".tool-status")).toBe("That song is no longer loaded.");
    });
    expect(button("#cut-wav").disabled).toBe(false);
  });

  it("plays a preview of the cut and drops it when the times change", async () => {
    const { engine } = await openWith();
    button("#cut-preview").click();
    await vi.waitFor(() => {
      expect(find(document, ".cut-audio", HTMLAudioElement).src).toBe("blob:2");
    });
    expect(engine.exportAudio.mock.calls[0]?.[1]).toBe("preview");
    expect(play).toHaveBeenCalled();
    type("#cut-end", "0:10");
    expect(revoke).toHaveBeenCalledWith("blob:2");
  });

  it("stops playback when the button is pressed while playing", async () => {
    await openWith();
    const audio = find(document, ".cut-audio", HTMLAudioElement);
    vi.spyOn(audio, "paused", "get").mockReturnValue(false);
    const pause = vi.spyOn(audio, "pause").mockImplementation(() => undefined);
    button("#cut-preview").click();
    expect(pause).toHaveBeenCalled();
    audio.dispatchEvent(new Event("play"));
    expect(button("#cut-preview").textContent).toBe("Stop");
  });

  it("says so when the browser refuses to play", async () => {
    await openWith();
    play.mockRejectedValueOnce(new Error("NotAllowed"));
    button("#cut-preview").click();
    await vi.waitFor(() => {
      expect(textOf(".tool-status")).toMatch(/did not start playback/);
    });
  });

  it("listens to the original from the point tapped, and moves a handle when dragged", async () => {
    await openWith();
    const canvas = find(document, ".cut-wave", HTMLCanvasElement);
    vi.spyOn(canvas, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 300, 120));
    canvas.setPointerCapture = vi.fn();
    canvas.dispatchEvent(new PointerEvent("pointerup", { clientX: 150 }));
    const audio = find(document, ".cut-audio", HTMLAudioElement);
    expect(audio.src).toBe("blob:1");
    expect(audio.currentTime).toBe(15);
    canvas.dispatchEvent(new PointerEvent("pointerdown", { clientX: 1 }));
    canvas.dispatchEvent(new PointerEvent("pointermove", { clientX: 30 }));
    canvas.dispatchEvent(new PointerEvent("pointerup", { clientX: 30 }));
    expect(field("#cut-start").value).toBe("0:03.0");
  });

  it("redraws the waveform when the window is resized", async () => {
    await openWith();
    const canvas = find(document, ".cut-wave", HTMLCanvasElement);
    const getContext = vi.spyOn(canvas, "getContext").mockReturnValue(null);
    window.dispatchEvent(new Event("resize"));
    expect(getContext).toHaveBeenCalledWith("2d");
  });

  it("releases the previous song when another file is opened", async () => {
    const { engine } = await openWith();
    pickFiles(find(document, "input[type=file]", HTMLInputElement), [audioFile("Next.mp3")]);
    await vi.waitFor(() => {
      expect(textOf(".cut-name")).toBe("Next.mp3");
    });
    expect(engine.drop).toHaveBeenCalledWith(engine.load.mock.calls[0]?.[0]);
    expect(revoke).toHaveBeenCalledWith("blob:1");
  });

  it("shows why a file could not be opened", async () => {
    openToolPage("static/tools/audio-cutter/index.html");
    const { deps, decode } = fakeTools();
    decode.mockRejectedValueOnce(new Error("bad"));
    const root = find(document, "[data-tool]", HTMLElement);
    new Cutter(root, deps).start();
    pickFiles(find(root, "input[type=file]", HTMLInputElement), [audioFile()]);
    await vi.waitFor(() => {
      expect(textOf(".tool-status")).toMatch(/could not be read as audio/);
    });
    expect(find(document, ".cut-editor", HTMLElement).hidden).toBe(true);
  });
});
