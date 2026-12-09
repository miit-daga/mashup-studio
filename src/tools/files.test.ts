// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { reportError } from "../boundary/log";
import {
  attempt,
  bindDropZone,
  loadFile,
  optional,
  progressText,
  saveFile,
  setText,
} from "./files";
import { audioFile, fakeTools, pickFiles, toolAnalysis } from "./test-support/tool-page";

vi.mock("../boundary/log");

function zone(multiple: boolean) {
  const root = document.createElement("div");
  root.innerHTML = `<input type="file"${multiple ? " multiple" : ""}><label>Choose</label>`;
  const input = root.querySelector("input");
  if (input === null) throw new Error("no input");
  const onFiles = vi.fn<(files: File[]) => void>();
  bindDropZone(root, onFiles);
  return { root, input, onFiles };
}

function dropEvent(type: string, files: readonly File[] = []): Event {
  const event = new Event(type, { cancelable: true });
  Object.defineProperty(event, "dataTransfer", { value: { files } });
  return event;
}

const song = audioFile("a.mp3");
const named = audioFile("b.flac", "");
const text = audioFile("notes.txt", "text/plain");

afterEach(() => {
  vi.restoreAllMocks();
});

describe("bindDropZone", () => {
  it("passes picked audio files on and clears the input for the next pick", () => {
    const { input, onFiles } = zone(true);
    pickFiles(input, [song, text, named]);
    expect(onFiles).toHaveBeenCalledWith([song, named]);
    expect(input.value).toBe("");
  });

  it("keeps only the first file when the input takes one", () => {
    const { root, onFiles } = zone(false);
    root.dispatchEvent(dropEvent("drop", [song, named]));
    expect(onFiles).toHaveBeenCalledWith([song]);
  });

  it("highlights the zone while files are dragged over it", () => {
    const { root } = zone(true);
    const over = dropEvent("dragover");
    root.dispatchEvent(over);
    expect(over.defaultPrevented).toBe(true);
    expect(root.classList.contains("over")).toBe(true);
    root.dispatchEvent(dropEvent("dragleave"));
    expect(root.classList.contains("over")).toBe(false);
  });

  it("ignores a drop with no audio in it", () => {
    const { root, onFiles } = zone(true);
    const drop = dropEvent("drop", [text]);
    root.dispatchEvent(drop);
    expect(drop.defaultPrevented).toBe(true);
    expect(onFiles).not.toHaveBeenCalled();
  });
});

describe("loadFile", () => {
  it("decodes the file and has the engine analyze it", async () => {
    const { deps, engine, decode } = fakeTools();
    const progress = vi.fn<(fraction: number, message: string) => void>();
    await expect(loadFile(deps, "s1", song, progress)).resolves.toEqual(toolAnalysis());
    expect(decode).toHaveBeenCalledOnce();
    expect(engine.load).toHaveBeenCalledWith("s1", expect.anything(), progress);
    expect(progress).toHaveBeenCalledWith(0, "Reading the file");
  });

  it("explains a file the browser cannot decode", async () => {
    const { deps, decode } = fakeTools();
    decode.mockRejectedValueOnce(new DOMException("bad data", "EncodingError"));
    await expect(loadFile(deps, "s1", song, vi.fn())).rejects.toThrow(
      "This file could not be read as audio",
    );
  });
});

describe("attempt", () => {
  it("returns what the work returns", async () => {
    const show = vi.fn();
    await expect(attempt("x", () => Promise.resolve(5), show)).resolves.toBe(5);
    expect(show).not.toHaveBeenCalled();
  });

  it.each([
    [new Error("The engine said no."), "The engine said no."],
    [{ name: "Odd", message: "not an Error instance" }, "Something went wrong. Try again."],
  ])("reports a failure and shows its message (%o)", async (failure: Error, message) => {
    const show = vi.fn();
    await expect(attempt("cutting", () => Promise.reject(failure), show)).resolves.toBeNull();
    expect(show).toHaveBeenCalledWith(message);
    expect(reportError).toHaveBeenCalledWith("cutting", failure);
  });
});

describe("small helpers", () => {
  beforeEach(() => {
    document.body.innerHTML = `<p class="a"></p><button class="b"></button>`;
  });

  it("finds optional elements of the right type only", () => {
    expect(optional(document, ".b", HTMLButtonElement)).toBeInstanceOf(HTMLButtonElement);
    expect(optional(document, ".a", HTMLButtonElement)).toBeNull();
    expect(optional(document, ".missing", HTMLElement)).toBeNull();
  });

  it("sets text where the element exists and skips it where not", () => {
    setText(document, ".a", "hello");
    setText(document, ".missing", "nobody");
    expect(document.querySelector(".a")?.textContent).toBe("hello");
  });

  it("writes progress as a percentage", () => {
    expect(progressText(0.426, "Encoding MP3")).toBe("Encoding MP3, 43%");
  });
});

describe("saveFile", () => {
  it("starts the download and leaves a link, releasing the previous one", () => {
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => undefined);
    const urls = ["blob:first", "blob:second"];
    vi.spyOn(URL, "createObjectURL").mockImplementation(() => urls.shift() ?? "blob:none");
    const revoke = vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined);
    const output = document.createElement("p");
    saveFile(output, new Uint8Array([1]), "Song (cut).mp3");
    saveFile(output, new Uint8Array([2]), "Song (cut).wav");
    const link = output.querySelector("a");
    expect(link?.download).toBe("Song (cut).wav");
    expect(link?.getAttribute("href")).toBe("blob:second");
    expect(revoke).toHaveBeenCalledWith("blob:first");
    expect(click).toHaveBeenCalledTimes(2);
    expect(output.textContent).toContain("If the download did not start");
  });
});
