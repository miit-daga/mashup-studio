import { describe, expect, it } from "vitest";
import { projectOf, songInput } from "../engine/test-support/signals";
import { analysisFixture, planFixture } from "../lib/studio/test-support/fixtures";
import { parseFromWorker, parseToWorker } from "./messages";

const project = projectOf([songInput("a", 0, 10), songInput("b", 5, 20)]);
const audio = { left: new Float32Array(4), right: new Float32Array(4), sampleRate: 44_100 };

describe("parseToWorker", () => {
  it.each([
    ["load", { type: "load", requestId: 1, id: "a", ...audio }],
    ["drop", { type: "drop", id: "a" }],
    ["plan", { type: "plan", requestId: 2, project }],
    ["full render", { type: "render", requestId: 3, project, preview: null }],
    ["preview", { type: "render", requestId: 4, project, preview: 0 }],
    ["practice copy", { type: "render", requestId: 5, project, preview: null, speed: 0.8 }],
  ])("accepts a %s message", (_label, message) => {
    expect(parseToWorker(message)).toEqual(message);
  });

  it.each([
    ["an unknown type", { type: "stop" }],
    [
      "plain arrays instead of audio",
      { type: "load", requestId: 1, id: "a", left: [0], right: [0], sampleRate: 1 },
    ],
    ["a zero sample rate", { type: "load", requestId: 1, id: "a", ...audio, sampleRate: 0 }],
    ["a negative preview", { type: "render", requestId: 3, project, preview: -1 }],
    ["a speed above 1", { type: "render", requestId: 3, project, preview: null, speed: 1.5 }],
    ["a speed below half", { type: "render", requestId: 3, project, preview: null, speed: 0.4 }],
    [
      "a pitch shift past an octave",
      { type: "plan", requestId: 2, project: projectOf([songInput("a", 0, 10, { pitch: 7 })]) },
    ],
    [
      "a tempo reading of 1.5x",
      {
        type: "plan",
        requestId: 2,
        project: projectOf([songInput("a", 0, 10, { tempoMult: 1.5 })]),
      },
    ],
    ["not an object", "load"],
  ])("rejects %s", (_label, message) => {
    expect(parseToWorker(message)).toBeNull();
  });

  it.each([0.5, 1, 2, null])("accepts a tempo reading of %s", (tempoMult) => {
    const message = {
      type: "plan",
      requestId: 2,
      project: projectOf([songInput("a", 0, 10, { tempoMult })]),
    };
    expect(parseToWorker(message)).toEqual(message);
  });
});

describe("parseFromWorker", () => {
  const plan = planFixture(["a", "b"]);

  it.each([
    ["progress", { type: "progress", requestId: 1, fraction: 0.5, message: "Analyzing" }],
    ["loaded", { type: "loaded", requestId: 1, id: "a", analysis: analysisFixture() }],
    [
      "loaded with a suggested part",
      {
        type: "loaded",
        requestId: 1,
        id: "a",
        analysis: analysisFixture({ highlight: { start: 30.5, end: 62.5 } }),
      },
    ],
    ["planned", { type: "planned", requestId: 2, plan }],
    [
      "rendered",
      {
        type: "rendered",
        requestId: 3,
        plan,
        wav: new Uint8Array(2),
        mp3: null,
        duration: 1,
        lufs: null,
        peakDb: -1,
      },
    ],
    ["failed", { type: "failed", requestId: 4, message: "No audio" }],
  ])("accepts a %s message", (_label, message) => {
    expect(parseFromWorker(message)).toEqual(message);
  });

  it.each([
    ["a missing request id", { type: "progress", fraction: 0.5, message: "x" }],
    [
      "a WAV that is not bytes",
      {
        type: "rendered",
        requestId: 3,
        plan,
        wav: [1],
        mp3: null,
        duration: 1,
        lufs: null,
        peakDb: -1,
      },
    ],
    [
      "an analysis without a key",
      { type: "loaded", requestId: 1, id: "a", analysis: { ...analysisFixture(), key: null } },
    ],
    ["null", null],
  ])("rejects %s", (_label, message) => {
    expect(parseFromWorker(message)).toBeNull();
  });
});
