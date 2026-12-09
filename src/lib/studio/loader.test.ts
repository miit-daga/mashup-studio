import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { decodeAudio } from "../../boundary/decode";
import type { Engine } from "../../boundary/engine-client";
import { fetchFromYouTube, helperAvailable } from "../../boundary/helper";
import { reportError } from "../../boundary/log";
import { rememberHelper } from "../../boundary/saved-state";
import { loadSongFile, saveSongFile } from "../../boundary/store";
import { Loader } from "./loader";
import { DEFAULT_SETTINGS, newRow, type Row } from "./model";
import { Studio } from "./studio";
import { analysisFixture } from "./test-support/fixtures";

vi.mock("../../boundary/decode");
vi.mock("../../boundary/helper");
vi.mock("../../boundary/log");
vi.mock("../../boundary/saved-state");
vi.mock("../../boundary/store");

const audio = { left: new Float32Array(4), right: new Float32Array(4), sampleRate: 44_100 };

function fakeEngine(duration = 40) {
  return {
    load: vi.fn<Engine["load"]>((_id, _audio, progress) => {
      progress?.(0.5, "Finding the beat");
      return Promise.resolve(analysisFixture({ duration }));
    }),
    drop: vi.fn<Engine["drop"]>(),
    plan: vi.fn<Engine["plan"]>(),
    render: vi.fn<Engine["render"]>(),
  };
}

function setup(row: Partial<Row> = {}, duration = 40) {
  const first = { ...newRow(), ...row };
  const studio = new Studio({
    rows: [first, newRow()],
    transitions: [],
    settings: DEFAULT_SETTINGS,
  });
  const engine = fakeEngine(duration);
  const changes = vi.fn<(structural: boolean) => void>();
  studio.onChange(changes);
  return { studio, engine, changes, key: first.key, loader: new Loader(studio, engine) };
}

const file = (name: string): File => new File(["RIFF"], name, { type: "audio/wav" });

beforeEach(() => {
  vi.mocked(decodeAudio).mockResolvedValue(audio);
  vi.mocked(helperAvailable).mockResolvedValue(true);
  vi.mocked(saveSongFile).mockResolvedValue();
  vi.mocked(loadSongFile).mockResolvedValue(new Blob(["RIFF"]));
});

afterEach(() => {
  vi.resetAllMocks();
  vi.restoreAllMocks();
});

describe("Loader.fromFile", () => {
  it("stores, decodes and analyzes the file, then marks the song ready", async () => {
    const { studio, engine, key, loader } = setup();
    const song = file("My_Song.wav");
    await loader.fromFile(key, song);
    expect(saveSongFile).toHaveBeenCalledWith(key, song);
    expect(engine.load).toHaveBeenCalledWith(key, audio, expect.any(Function));
    const runtime = studio.runtimeOf(key);
    expect(runtime).toMatchObject({
      status: "ready",
      message: "",
      progress: 1,
      analysis: analysisFixture(),
    });
    expect(runtime.url).toMatch(/^blob:/);
    expect(studio.saved.rows[0]).toMatchObject({
      source: "file",
      origin: "My_Song.wav",
      title: "My Song",
    });
  });

  it.each([
    ["My_Song.wav", "My Song"],
    ["live.at.home.flac", "live.at.home"],
    ["__.mp3", "Untitled song"],
    [".ogg", "Untitled song"],
  ])("names %s %j", async (name, title) => {
    const { studio, key, loader } = setup();
    await loader.fromFile(key, file(name));
    expect(studio.saved.rows[0]?.title).toBe(title);
  });

  it("shows decoding and analysis progress while it works", async () => {
    const { studio, key, loader, changes } = setup();
    const seen: string[] = [];
    changes.mockImplementation(() => {
      const runtime = studio.runtimeOf(key);
      seen.push(`${runtime.status} ${runtime.message} ${String(runtime.progress)}`);
    });
    await loader.fromFile(key, file("a.wav"));
    expect(seen).toEqual(["loading Decoding 0", "loading Finding the beat 0.5", "ready  1"]);
  });

  it.each([
    [40, "0:40"],
    [200, "1:00"],
  ])("keeps the first minute at most of a %i s song", async (duration, end) => {
    const { studio, key, loader } = setup({ start: "0:30", end: "1:00" }, duration);
    await loader.fromFile(key, file("a.wav"));
    expect(studio.saved.rows[0]).toMatchObject({ start: "0:00", end });
  });

  it("lets go of the previous audio when a song is replaced", async () => {
    const revoke = vi.spyOn(URL, "revokeObjectURL");
    const { studio, key, loader } = setup();
    await loader.fromFile(key, file("a.wav"));
    const old = studio.runtimeOf(key).url;
    await loader.fromFile(key, file("b.wav"));
    expect(revoke).toHaveBeenCalledWith(old);
    expect(studio.runtimeOf(key).url).not.toBe(old);
  });

  it.each([
    [new Error("This file is not audio."), "This file is not audio."],
    ["broken", "Could not load this song."],
  ])("reports a file it cannot decode (%s)", async (error, message) => {
    vi.mocked(decodeAudio).mockRejectedValue(error);
    const { studio, key, loader } = setup();
    await loader.fromFile(key, file("a.txt"));
    expect(studio.runtimeOf(key)).toMatchObject({ status: "error", message });
    expect(reportError).toHaveBeenCalledWith(`loading song ${key}`, error);
  });
});

describe("Loader.fromYouTube", () => {
  const link = "https://youtu.be/abcdefghijk";

  it("explains how to get the helper when it is not running", async () => {
    vi.mocked(helperAvailable).mockResolvedValue(false);
    const { studio, key, loader } = setup();
    await loader.fromYouTube(key, link);
    expect(studio.helperOnline).toBe(false);
    expect(studio.runtimeOf(key)).toMatchObject({
      status: "error",
      message:
        "The YouTube helper isn't running on this computer. Set it up, start it, then try again.",
    });
    expect(fetchFromYouTube).not.toHaveBeenCalled();
    expect(rememberHelper).not.toHaveBeenCalled();
  });

  it("downloads through the helper, then loads the song like a file", async () => {
    vi.mocked(fetchFromYouTube).mockImplementation((_url, onStatus) => {
      onStatus("Downloading from YouTube");
      return Promise.resolve({ video: "abcdefghijk", title: "A Song", bytes: new ArrayBuffer(4) });
    });
    const { studio, key, loader, changes } = setup();
    const messages: string[] = [];
    changes.mockImplementation(() => messages.push(studio.runtimeOf(key).message));
    await loader.fromYouTube(key, link);
    expect(studio.helperOnline).toBe(true);
    expect(rememberHelper).toHaveBeenCalled();
    expect(fetchFromYouTube).toHaveBeenCalledWith(link, expect.any(Function));
    expect(messages.slice(0, 2)).toEqual(["Looking for the helper", "Downloading from YouTube"]);
    expect(studio.saved.rows[0]).toMatchObject({
      source: "youtube",
      origin: link,
      title: "A Song",
      start: "0:00",
      end: "0:40",
    });
    expect(vi.mocked(saveSongFile).mock.calls[0]?.[1].type).toBe("audio/wav");
    expect(studio.ready(key)).toBe(true);
  });

  it("shows the helper's error", async () => {
    vi.mocked(fetchFromYouTube).mockRejectedValue(new Error("Video unavailable"));
    const { studio, key, loader } = setup();
    await loader.fromYouTube(key, link);
    expect(studio.runtimeOf(key)).toMatchObject({ status: "error", message: "Video unavailable" });
  });
});

describe("Loader.restore", () => {
  it("does nothing for a song that never had audio", async () => {
    const { studio, key, loader } = setup();
    await loader.restore({ ...newRow(), key });
    expect(loadSongFile).not.toHaveBeenCalled();
    expect(studio.runtimeOf(key).status).toBe("empty");
  });

  it("asks for the audio again when the browser no longer has it", async () => {
    vi.mocked(loadSongFile).mockResolvedValue(null);
    const { studio, key, loader } = setup({ source: "file" });
    await loader.restore({ ...newRow(), key, source: "file" });
    expect(studio.runtimeOf(key)).toMatchObject({
      status: "missing",
      message: "Add this song's audio again to use it.",
    });
  });

  it("brings back stored audio and keeps the saved times", async () => {
    const { studio, key, loader } = setup({ source: "youtube", start: "0:10", end: "0:50" });
    const row = studio.saved.rows[0] ?? newRow();
    await loader.restore(row);
    expect(loadSongFile).toHaveBeenCalledWith(key);
    expect(studio.ready(key)).toBe(true);
    expect(studio.saved.rows[0]).toMatchObject({ start: "0:10", end: "0:50" });
  });
});

describe("Loader suggested part", () => {
  const highlight = { start: 62.5, end: 94.25 };

  function withHighlight(row: Partial<Row> = {}) {
    const opened = setup(row, 200);
    opened.engine.load.mockResolvedValue(analysisFixture({ duration: 200, highlight }));
    return opened;
  }

  it("fills empty times with the suggested part and marks them as suggested", async () => {
    const { studio, key, loader } = withHighlight();
    await loader.fromFile(key, file("a.wav"));
    expect(studio.saved.rows[0]).toMatchObject({ start: "1:02.50", end: "1:34.25" });
    expect(studio.runtimeOf(key).suggested).toBe(true);
  });

  it("keeps a start someone typed and falls back to the first minute", async () => {
    const { studio, key, loader } = withHighlight({
      source: "file",
      origin: "a.wav",
      start: "0:10",
    });
    await loader.fromFile(key, file("a.wav"));
    expect(studio.saved.rows[0]).toMatchObject({ start: "0:10", end: "1:00" });
    expect(studio.runtimeOf(key).suggested).toBe(false);
  });

  it("keeps the times when the same file is added again", async () => {
    const { studio, key, loader } = withHighlight({
      source: "file",
      origin: "a.wav",
      start: "0:20",
      end: "0:50",
    });
    await loader.fromFile(key, file("a.wav"));
    expect(studio.saved.rows[0]).toMatchObject({ start: "0:20", end: "0:50" });
  });

  it("keeps the times when the same YouTube link is fetched again", async () => {
    const link = "https://youtu.be/abcdefghijk";
    vi.mocked(fetchFromYouTube).mockResolvedValue({
      video: "abcdefghijk",
      title: "A Song",
      bytes: new ArrayBuffer(4),
    });
    const { studio, key, loader } = withHighlight({
      source: "youtube",
      origin: link,
      start: "0:20",
      end: "0:50",
    });
    await loader.fromYouTube(key, link);
    expect(studio.saved.rows[0]).toMatchObject({ title: "A Song", start: "0:20", end: "0:50" });
  });
});

describe("Loader.expectFile", () => {
  it("asks for a shared song's file by name", () => {
    const { studio, key, loader } = setup();
    loader.expectFile(key, "My song.mp3");
    expect(studio.runtimeOf(key)).toMatchObject({
      status: "missing",
      message: "Add the file: My song.mp3",
    });
  });
});
