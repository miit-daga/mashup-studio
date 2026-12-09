import { describe, expect, it } from "vitest";
import {
  analysisNotes,
  baseName,
  bpmText,
  fadeSeconds,
  gridText,
  keyConfidenceText,
  readCut,
  shiftTempo,
  tempoReadout,
} from "./format";
import { toolAnalysis } from "./test-support/fake-engine";

describe("tempo wording", () => {
  it.each([
    [128, 1, "128 BPM"],
    [127.96, 1, "128 BPM"],
    [92.54, 1, "92.5 BPM"],
    [128, 0.5, "64 BPM"],
    [85.3, 2, "170.6 BPM"],
  ] as const)("%d BPM at x%d reads %s", (bpm, mult, text) => {
    expect(bpmText(bpm, mult)).toBe(text);
  });

  it("says when no beat was found", () => {
    expect(tempoReadout(toolAnalysis({ beatMethod: "none" }))).toBe("No steady beat");
    expect(tempoReadout(toolAnalysis(), 2)).toBe("256 BPM");
  });

  it.each([
    [0.82, "Steady, 82% of beats line up"],
    [0.5, "Steady, 50% of beats line up"],
    [0.49, "Unsure, 49% of beats line up"],
  ])("beat grid %d reads %s", (quality, text) => {
    expect(gridText(quality)).toBe(text);
  });

  it("steps through half, as detected and double", () => {
    expect(shiftTempo(1, "half")).toBe(0.5);
    expect(shiftTempo(0.5, "half")).toBe(0.5);
    expect(shiftTempo(2, "half")).toBe(1);
    expect(shiftTempo(1, "double")).toBe(2);
    expect(shiftTempo(2, "double")).toBe(2);
    expect(shiftTempo(0.5, "double")).toBe(1);
  });
});

describe("key confidence", () => {
  it.each([
    [0.23, "High"],
    [0.1, "High"],
    [0.06, "Medium"],
    [0.02, "Medium"],
    [0.01, "Low"],
  ])("a margin of %d is %s", (confidence, text) => {
    expect(keyConfidenceText(confidence)).toBe(text);
  });
});

describe("analysisNotes", () => {
  const key = { tonic: 0, mode: "major", name: "C major", camelot: "8B" } as const;

  it("has nothing to say about a clear reading", () => {
    expect(analysisNotes(toolAnalysis())).toEqual([]);
  });

  it("flags an unsure tempo and an unsure key", () => {
    const notes = analysisNotes(
      toolAnalysis({ beatQuality: 0.3, key: { ...key, confidence: 0.01 } }),
    );
    expect(notes).toHaveLength(2);
    expect(notes[0]).toMatch(/tempo is unsure/);
    expect(notes[1]).toMatch(/key is unsure/);
  });

  it("explains a song without a beat instead of calling the tempo unsure", () => {
    expect(analysisNotes(toolAnalysis({ beatMethod: "none", beatQuality: 0 }))).toEqual([
      "No steady beat was found, so there is no tempo to show.",
    ]);
  });
});

describe("baseName", () => {
  it.each([
    ["My Song.mp3", "My Song"],
    ["take.2.flac", "take.2"],
    ["noext", "noext"],
    [".mp3", "audio"],
  ])("%s becomes %s", (name, base) => {
    expect(baseName(name)).toBe(base);
  });
});

describe("cutter form", () => {
  const form = { start: "0:10", end: "1:05.5", fadeIn: "2", fadeOut: "" };

  it("reads times and fades", () => {
    expect(readCut(form, 120)).toEqual({
      cut: { start: 10, end: 65.5, fadeIn: 2, fadeOut: 0 },
      problem: "",
    });
  });

  it("treats an end past the song as its end", () => {
    expect(readCut({ ...form, end: "9:00" }, 120).cut?.end).toBe(120);
  });

  it.each([
    [{ ...form, start: "abc" }, "Enter times like 1:05 or 1:05.5."],
    [{ ...form, end: "" }, "Enter times like 1:05 or 1:05.5."],
    [{ ...form, start: "3:00" }, "The start is after the end of the song."],
    [{ ...form, end: "0:05" }, "The end must come after the start."],
  ])("explains what is wrong with %j", (bad, problem) => {
    expect(readCut(bad, 120)).toEqual({ cut: null, problem });
  });

  it.each([
    ["1.5", 1.5],
    ["-3", 0],
    ["45", 30],
    ["", 0],
    ["x", 0],
  ])("fade %j is %d seconds", (text, seconds) => {
    expect(fadeSeconds(text)).toBe(seconds);
  });
});
