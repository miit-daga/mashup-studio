// @vitest-environment happy-dom
import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, type MockInstance, vi } from "vitest";
import { Cutter } from "./cutter";
import { audioFile, fakeTools, renderedToolDeps, renderTool } from "./test-support/fake-engine";

vi.mock("./use-tool-deps", () => ({ useToolDeps: () => renderedToolDeps() }));

let play: MockInstance<HTMLMediaElement["play"]>;
let click: MockInstance<HTMLElement["click"]>;

beforeEach(() => {
  play = vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined);
  vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => undefined);
  click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);
  vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:cut");
  vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

async function openSong() {
  const tools = fakeTools();
  renderTool(<Cutter />, tools.deps);
  fireEvent.change(screen.getByLabelText("Audio file"), {
    target: { files: [audioFile("My Song.mp3"), audioFile("second.mp3")] },
  });
  await screen.findByText("My Song.mp3");
  return tools;
}

const field = (label: string): HTMLInputElement => {
  const input = screen.getByLabelText(label);
  if (!(input instanceof HTMLInputElement)) throw new Error(`${label} is not an input`);
  return input;
};

function audioElement(): HTMLAudioElement {
  const audio = document.querySelector("audio");
  if (audio === null) throw new Error("no audio element");
  return audio;
}

function type(label: string, value: string): void {
  fireEvent.input(field(label), { target: { value } });
}

describe("audio cutter", () => {
  it("opens one file on the whole song", async () => {
    const { engine } = await openSong();
    expect(engine.load).toHaveBeenCalledTimes(1);
    expect(field("Start").value).toBe("0:00");
    expect(field("End").value).toBe("0:30.0");
    expect(screen.getByText("Length of the cut: 0:30.0")).toBeTruthy();
    expect(screen.getByRole("img", { name: /Waveform of the song/ })).toBeTruthy();
  });

  it("updates the length as times are typed and explains bad times", async () => {
    await openSong();
    type("Start", "0:10");
    expect(screen.getByText("Length of the cut: 0:20.0")).toBeTruthy();
    type("End", "0:05");
    expect(screen.getByText("The end must come after the start.")).toBeTruthy();
  });

  it("saves the cut as MP3 with its fades and offers a link", async () => {
    const { engine } = await openSong();
    type("Start", "0:02");
    type("Fade out, seconds", "2");
    fireEvent.click(screen.getByRole("button", { name: "Save MP3" }));
    await screen.findByRole("link", { name: "My Song (cut).mp3" });
    expect(engine.exportAudio.mock.calls[0]?.[0]).toEqual({
      kind: "cut",
      id: engine.load.mock.calls[0]?.[0],
      start: 2,
      end: 30,
      fadeIn: 0,
      fadeOut: 2,
    });
    expect(engine.exportAudio.mock.calls[0]?.[1]).toBe("mp3");
    expect(click).toHaveBeenCalled();
  });

  it("saves a WAV too", async () => {
    const { engine } = await openSong();
    fireEvent.click(screen.getByRole("button", { name: "Save WAV" }));
    await screen.findByRole("link", { name: "My Song (cut).wav" });
    expect(engine.exportAudio.mock.calls[0]?.[1]).toBe("wav");
  });

  it("does not export a cut with bad times and says why", async () => {
    const { engine } = await openSong();
    type("End", "abc");
    fireEvent.click(screen.getByRole("button", { name: "Save MP3" }));
    await waitFor(() => {
      expect(screen.getByRole("status").textContent).toBe("Enter times like 1:05 or 1:05.5.");
    });
    expect(engine.exportAudio).not.toHaveBeenCalled();
  });

  it("renders a preview once and plays it until the cut changes", async () => {
    const { engine } = await openSong();
    const preview = screen.getByRole("button", { name: "Play the cut" });
    fireEvent.click(preview);
    await waitFor(() => {
      expect(play).toHaveBeenCalledTimes(1);
    });
    expect(engine.exportAudio.mock.calls[0]?.[1]).toBe("preview");
    fireEvent.click(preview);
    await waitFor(() => {
      expect(play).toHaveBeenCalledTimes(2);
    });
    expect(engine.exportAudio).toHaveBeenCalledTimes(1);
    type("Fade in, seconds", "1");
    fireEvent.click(preview);
    await waitFor(() => {
      expect(engine.exportAudio).toHaveBeenCalledTimes(2);
    });
  });

  it("says when the browser refuses to play", async () => {
    await openSong();
    play.mockRejectedValue(new Error("blocked"));
    fireEvent.click(screen.getByRole("button", { name: "Play the cut" }));
    await waitFor(() => {
      expect(screen.getByRole("status").textContent).toBe(
        "Your browser did not start playback. Press play again.",
      );
    });
  });

  it("shows the reason when the file can't be read", async () => {
    const { deps, decode } = fakeTools();
    decode.mockRejectedValue(new Error("bad"));
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    renderTool(<Cutter />, deps);
    fireEvent.change(screen.getByLabelText("Audio file"), {
      target: { files: [audioFile("broken.mp3")] },
    });
    await waitFor(() => {
      expect(screen.getByRole("status").textContent).toMatch(/could not be read as audio/);
    });
    expect(screen.queryByRole("img")).toBeNull();
  });

  it("releases the first song when a second one is opened", async () => {
    const { engine } = await openSong();
    fireEvent.change(screen.getByLabelText("Audio file"), {
      target: { files: [audioFile("second.mp3")] },
    });
    await screen.findByText("second.mp3");
    expect(engine.drop).toHaveBeenCalledWith(engine.load.mock.calls[0]?.[0]);
  });

  it("turns Play the cut into Stop while something plays", async () => {
    await openSong();
    const audio = audioElement();
    const pause = vi.spyOn(audio, "pause").mockImplementation(() => undefined);
    fireEvent.play(audio);
    fireEvent.click(screen.getByRole("button", { name: "Stop" }));
    expect(pause).toHaveBeenCalled();
    fireEvent.ended(audio);
    expect(screen.getByRole("button", { name: "Play the cut" })).toBeTruthy();
  });

  it("listens to the original from a tap on the waveform", async () => {
    await openSong();
    const canvas = screen.getByRole("img", { name: /Waveform/ });
    vi.spyOn(canvas, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 300, 100));
    fireEvent.pointerDown(canvas, { clientX: 150 });
    fireEvent.pointerUp(canvas, { clientX: 150 });
    expect(play).toHaveBeenCalledOnce();
  });
});
