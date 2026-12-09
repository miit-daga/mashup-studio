// @vitest-environment happy-dom
import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Joiner } from "./joiner";
import {
  audioFile,
  fakeTools,
  renderedToolDeps,
  renderTool,
  toolAnalysis,
} from "./test-support/fake-engine";

vi.mock("./use-tool-deps", () => ({ useToolDeps: () => renderedToolDeps() }));

beforeEach(() => {
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);
  vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:joined");
  vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const names = (): (string | null)[] =>
  within(screen.getByRole("list", { name: /Songs to join/ }))
    .getAllByRole("listitem")
    .map((item) => item.querySelector("p")?.textContent ?? null);

async function addSongs(count: number) {
  const tools = fakeTools();
  renderTool(<Joiner />, tools.deps);
  const files = ["a.mp3", "b.mp3", "c.mp3"].slice(0, count).map((name) => audioFile(name));
  fireEvent.change(screen.getByLabelText("Audio files"), { target: { files } });
  await waitFor(() => {
    expect(screen.getAllByText("0:30")).toHaveLength(count);
  });
  return tools;
}

describe("join songs", () => {
  it("asks for two songs before it can save", async () => {
    await addSongs(1);
    expect(screen.getByText("Add at least two songs.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Save MP3" }).getAttribute("aria-disabled")).toBe(
      "true",
    );
  });

  it("shows the joined length for the crossfade", async () => {
    await addSongs(2);
    expect(screen.getByText("Length of the joined file: 0:54")).toBeTruthy();
    fireEvent.input(screen.getByLabelText("Crossfade, seconds"), { target: { value: "0" } });
    expect(screen.getByText("Length of the joined file: 1:00")).toBeTruthy();
  });

  it("moves songs up and down and keeps focus on the pressed button", async () => {
    await addSongs(3);
    const down = screen.getByRole("button", { name: "Move a.mp3 down" });
    down.focus();
    fireEvent.click(down);
    expect(names()).toEqual(["b.mp3", "a.mp3", "c.mp3"]);
    expect(document.activeElement?.getAttribute("aria-label")).toBe("Move a.mp3 down");
    fireEvent.click(screen.getByRole("button", { name: "Move c.mp3 up" }));
    expect(names()).toEqual(["b.mp3", "c.mp3", "a.mp3"]);
    expect(document.activeElement?.getAttribute("aria-label")).toBe("Move c.mp3 up");
  });

  it("removes a song, releases it and moves focus to the next Remove", async () => {
    const { engine } = await addSongs(3);
    fireEvent.click(screen.getByRole("button", { name: "Remove a.mp3" }));
    expect(names()).toEqual(["b.mp3", "c.mp3"]);
    expect(engine.drop).toHaveBeenCalledTimes(1);
    expect(document.activeElement?.getAttribute("aria-label")).toBe("Remove b.mp3");
  });

  it("joins the songs in list order with the crossfade and loudness setting", async () => {
    const { engine } = await addSongs(2);
    fireEvent.click(screen.getByRole("button", { name: "Move b.mp3 up" }));
    fireEvent.click(screen.getByRole("switch", { name: "Match loudness" }));
    fireEvent.click(screen.getByRole("button", { name: "Save WAV" }));
    await screen.findByRole("link", { name: "Joined songs.wav" });
    const [first, second] = engine.load.mock.calls.map((call) => call[0]);
    expect(engine.exportAudio.mock.calls[0]?.[0]).toEqual({
      kind: "join",
      ids: [second, first],
      crossfade: 6,
      matchLoudness: false,
    });
  });

  it("marks a song that can't be read and leaves it out", async () => {
    const tools = fakeTools();
    tools.decode.mockRejectedValueOnce(new Error("bad"));
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    renderTool(<Joiner />, tools.deps);
    fireEvent.change(screen.getByLabelText("Audio files"), {
      target: { files: [audioFile("bad.mp3"), audioFile("b.mp3"), audioFile("c.mp3")] },
    });
    expect(await screen.findByText(/could not be read as audio/)).toBeTruthy();
    await waitFor(() => {
      expect(screen.getByText("Length of the joined file: 0:54")).toBeTruthy();
    });
  });

  it("releases a song removed while it was still loading", async () => {
    const tools = fakeTools();
    let finish: () => void = () => undefined;
    tools.engine.load.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = () => {
            resolve(toolAnalysis());
          };
        }),
    );
    renderTool(<Joiner />, tools.deps);
    fireEvent.change(screen.getByLabelText("Audio files"), {
      target: { files: [audioFile("a.mp3")] },
    });
    await waitFor(() => {
      expect(tools.engine.load).toHaveBeenCalled();
    });
    fireEvent.click(screen.getByRole("button", { name: "Remove a.mp3" }));
    finish();
    await waitFor(() => {
      expect(tools.engine.drop).toHaveBeenCalledTimes(1);
    });
  });
});
