// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { find, findAll } from "../ui/dom";
import { Joiner } from "./joiner";
import { audioFile, fakeTools, openToolPage, pickFiles } from "./test-support/tool-page";

vi.mock("../boundary/log");

const button = (id: string) => find(document, id, HTMLButtonElement);
const textOf = (selector: string) => find(document, selector, HTMLElement).textContent;
const names = () =>
  findAll(document, ".join-list .r-name", HTMLElement).map((node) => node.textContent);
const songButton = (index: number, action: string) =>
  findAll(document, `.join-list [data-action="${action}"]`, HTMLButtonElement)[index];

function open() {
  openToolPage("legacy/tools/join-songs/index.html");
  const tools = fakeTools();
  const root = find(document, "[data-tool]", HTMLElement);
  new Joiner(root, tools.deps).start();
  const add = (...files: File[]): void => {
    pickFiles(find(root, "input[type=file]", HTMLInputElement), files);
  };
  return { ...tools, add };
}

async function openWithSongs(...titles: string[]) {
  const tools = open();
  tools.add(...titles.map((title) => audioFile(`${title}.mp3`)));
  await vi.waitFor(() => {
    expect(tools.engine.load).toHaveBeenCalledTimes(titles.length);
    expect(button("#join-mp3").disabled).toBe(false);
  });
  return tools;
}

beforeEach(() => {
  vi.spyOn(URL, "createObjectURL").mockImplementation(() => "blob:joined");
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("join songs", () => {
  it("asks for two songs before it can save", () => {
    open();
    expect(textOf(".join-length")).toBe("Add at least two songs.");
    expect(button("#join-mp3").disabled).toBe(true);
    expect(button("#join-wav").disabled).toBe(true);
  });

  it("lists the songs with their length and the length of the result", async () => {
    await openWithSongs("A", "B", "C");
    expect(names()).toEqual(["A.mp3", "B.mp3", "C.mp3"]);
    expect(findAll(document, ".join-list .r-status", HTMLElement)[0]?.textContent).toBe("0:30");
    expect(textOf(".join-length")).toBe("Length of the joined file: 1:18");
    const crossfade = find(document, "#join-crossfade", HTMLInputElement);
    crossfade.value = "0";
    crossfade.dispatchEvent(new Event("input"));
    expect(textOf(".join-length")).toBe("Length of the joined file: 1:30");
  });

  it("reorders and removes songs, keeping focus on the moved song", async () => {
    const { engine } = await openWithSongs("A", "B", "C");
    expect(songButton(0, "up")?.disabled).toBe(true);
    expect(songButton(2, "down")?.disabled).toBe(true);
    songButton(0, "down")?.click();
    expect(names()).toEqual(["B.mp3", "A.mp3", "C.mp3"]);
    expect(document.activeElement).toBe(songButton(1, "down"));
    songButton(2, "up")?.click();
    expect(names()).toEqual(["B.mp3", "C.mp3", "A.mp3"]);
    songButton(0, "remove")?.click();
    expect(names()).toEqual(["C.mp3", "A.mp3"]);
    expect(engine.drop).toHaveBeenCalledWith(engine.load.mock.calls[1]?.[0]);
    expect(songButton(0, "remove")?.getAttribute("aria-label")).toBe("Remove C.mp3");
  });

  it("joins the songs in list order with the chosen crossfade and loudness setting", async () => {
    const { engine } = await openWithSongs("A", "B");
    songButton(0, "down")?.click();
    find(document, "#join-crossfade", HTMLInputElement).value = "4";
    find(document, "#join-match", HTMLInputElement).checked = false;
    button("#join-wav").click();
    await vi.waitFor(() => {
      expect(find(document, ".tool-output a", HTMLAnchorElement).download).toBe("Joined songs.wav");
    });
    const [a, b] = engine.load.mock.calls.map(([id]) => id);
    expect(engine.exportAudio).toHaveBeenCalledWith(
      { kind: "join", ids: [b, a], crossfade: 4, matchLoudness: false },
      "wav",
      expect.any(Function),
    );
    expect(button("#join-mp3").disabled).toBe(false);
  });

  it("shows the engine's message when joining fails", async () => {
    const { engine } = await openWithSongs("A", "B");
    engine.exportAudio.mockRejectedValueOnce(new Error("Out of memory."));
    button("#join-mp3").click();
    await vi.waitFor(() => {
      expect(textOf(".tool-status")).toBe("Out of memory.");
    });
    expect(find(document, ".tool-output", HTMLElement).textContent).toBe("");
  });

  it("marks a file it cannot read and joins the rest", async () => {
    const tools = open();
    tools.decode.mockRejectedValueOnce(new Error("bad"));
    tools.add(audioFile("Bad.mp3"), audioFile("A.mp3"), audioFile("B.mp3"));
    await vi.waitFor(() => {
      expect(button("#join-mp3").disabled).toBe(false);
    });
    const bad = findAll(document, ".join-list li", HTMLElement)[0];
    expect(bad?.classList.contains("failed")).toBe(true);
    expect(bad?.textContent).toMatch(/could not be read as audio/);
  });

  it("releases a song removed while it was still loading", async () => {
    const tools = open();
    let finish: () => void = () => undefined;
    tools.decode.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = () => {
            resolve({ left: new Float32Array(4), right: new Float32Array(4), sampleRate: 44_100 });
          };
        }),
    );
    tools.add(audioFile("Slow.mp3"));
    songButton(0, "remove")?.click();
    expect(names()).toEqual([]);
    await vi.waitFor(() => {
      expect(tools.decode).toHaveBeenCalled();
    });
    finish();
    await vi.waitFor(() => {
      expect(tools.engine.drop).toHaveBeenCalledWith(tools.engine.load.mock.calls[0]?.[0]);
    });
  });
});
