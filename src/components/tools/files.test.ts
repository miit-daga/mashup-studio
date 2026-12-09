// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";
import { attempt, audioFiles, progressText, runExport, savedFile } from "./files";
import { audioFile, fakeTools } from "./test-support/fake-engine";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("audioFiles", () => {
  const files = [audioFile("a.mp3"), audioFile("notes.txt", "text/plain"), audioFile("b.FLAC", "")];

  it("keeps audio by type or by name", () => {
    expect(audioFiles(files, true).map((f) => f.name)).toEqual(["a.mp3", "b.FLAC"]);
  });

  it("keeps only the first for a one-file tool", () => {
    expect(audioFiles(files, false).map((f) => f.name)).toEqual(["a.mp3"]);
  });
});

describe("attempt", () => {
  it("returns the result of work that succeeds", async () => {
    await expect(attempt("x", () => Promise.resolve(3), vi.fn())).resolves.toBe(3);
  });

  it("reports a failure and shows its message", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const show = vi.fn();
    await expect(
      attempt("x", () => Promise.reject(new Error("Engine busy")), show),
    ).resolves.toBeNull();
    expect(show).toHaveBeenCalledWith("Engine busy");
  });

  it("shows a general message for a failure that is not an Error", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const show = vi.fn();
    const work = async (): Promise<number> => {
      await Promise.resolve();
      // eslint-disable-next-line @typescript-eslint/only-throw-error -- some libraries throw strings
      throw "odd";
    };
    await expect(attempt("x", work, show)).resolves.toBeNull();
    expect(show).toHaveBeenCalledWith("Something went wrong. Try again.");
  });
});

describe("runExport", () => {
  it("shows progress, then clears it", async () => {
    const { deps } = fakeTools();
    const status = vi.fn();
    const job = { kind: "join", ids: ["a"], crossfade: 1, matchLoudness: true } as const;
    const result = await runExport(deps, job, "mp3", status);
    expect(result?.bytes).toEqual(new Uint8Array([1, 2, 3]));
    expect(status.mock.calls).toEqual([["Encoding MP3, 50%"], [""]]);
  });

  it("shows the engine's reason when it fails", async () => {
    const { deps, engine } = fakeTools();
    engine.exportAudio.mockRejectedValue(new Error("That song is no longer loaded. Add it again."));
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const status = vi.fn();
    const job = { kind: "join", ids: ["a"], crossfade: 1, matchLoudness: true } as const;
    await expect(runExport(deps, job, "wav", status)).resolves.toBeNull();
    expect(status).toHaveBeenLastCalledWith("That song is no longer loaded. Add it again.");
  });
});

describe("savedFile", () => {
  it.each([
    ["cut.mp3", "audio/mpeg"],
    ["cut.wav", "audio/wav"],
  ])("names %s as %s", (name, type) => {
    const create = vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:x");
    expect(savedFile(new Uint8Array([1]), name)).toEqual({ url: "blob:x", name });
    expect(create.mock.calls[0]?.[0]).toMatchObject({ type });
  });
});

it("writes progress as a percentage", () => {
  expect(progressText(0.4, "Finding the beat grid")).toBe("Finding the beat grid, 40%");
});
