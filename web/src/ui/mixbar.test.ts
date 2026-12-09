// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { type MixbarElements, mixbarElements, updateMixbar, updatePlayhead } from "./mixbar";
import { DEFAULT_SETTINGS, newRow } from "./model";
import { Studio } from "./studio";
import { planFixture } from "./test-support/fixtures";
import { loadPage } from "./test-support/page";

let el: MixbarElements;
let studio: Studio;

const output = (mp3Url: string | null) => ({
  key: "k",
  wavUrl: "blob:wav",
  mp3Url,
  duration: 30,
  lufs: -14,
  peakDb: -1,
});

beforeEach(() => {
  loadPage("static/studio/index.html");
  el = mixbarElements();
  studio = new Studio({ rows: [newRow(), newRow()], transitions: [], settings: DEFAULT_SETTINGS });
});

const classes = (node: Element): string[] => [...node.classList];

describe("updateMixbar without a plan", () => {
  it.each([
    [null, "Add songs to see the mix"],
    ["Song 2 has no audio yet.", "Song 2 has no audio yet."],
  ])("explains why there is no mix (%s)", (problem, text) => {
    studio.planProblem = problem;
    updateMixbar(el, studio, false, false);
    expect(el.overview.querySelector(".ov-empty")?.textContent).toBe(text);
    expect(el.render.disabled).toBe(true);
    expect(el.play.disabled).toBe(true);
    expect(el.state.textContent).toBe("");
  });
});

describe("updateMixbar with a plan", () => {
  beforeEach(() => {
    studio.plan = planFixture(["a", "b", "c"]);
  });

  it("draws each song, each switch and a playhead", () => {
    updateMixbar(el, studio, false, false);
    const blocks = [...el.overview.querySelectorAll(".ov-block")];
    expect(blocks.map((b) => b.textContent)).toEqual(["1  Song a", "2  Song b", "3  Song c"]);
    expect(el.overview.querySelectorAll(".ov-fade")).toHaveLength(3);
    expect(el.overview.querySelectorAll(".ov-switch")).toHaveLength(2);
    expect(el.overview.querySelectorAll(".ov-head")).toHaveLength(1);
  });

  it("alternates songs between two lanes in their own colours", () => {
    updateMixbar(el, studio, false, false);
    const blocks = [...el.overview.querySelectorAll<HTMLElement>(".ov-block")];
    expect(blocks.map((b) => b.style.top)).toEqual(["2px", "20px", "2px"]);
    expect(new Set(blocks.map((b) => b.style.background)).size).toBe(3);
  });

  it("scales the mix to the bar's width", () => {
    updateMixbar(el, studio, false, false);
    const plan = studio.plan;
    const last = [...el.overview.querySelectorAll<HTMLElement>(".ov-block")].at(-1);
    const song = plan?.songs.at(-1);
    const expected = ((song?.outOn ?? 0) / (plan?.duration ?? 1)) * 800;
    expect(Number.parseFloat(last?.style.left ?? "")).toBeCloseTo(expected);
  });

  it("offers a first render", () => {
    updateMixbar(el, studio, false, false);
    expect(el.render.disabled).toBe(false);
    expect(el.render.textContent).toBe("Render mix");
    expect(el.state.textContent).toBe("Not rendered yet");
    expect(el.mp3.hidden).toBe(true);
    expect(el.wav.hidden).toBe(true);
  });

  it("shows progress and blocks a second render while rendering", () => {
    studio.rendering = { fraction: 0.456, message: "Mixing" };
    updateMixbar(el, studio, false, false);
    expect(el.render.disabled).toBe(true);
    expect(el.state.textContent).toBe("Mixing… 46%");
  });

  it("marks a failed render as an error", () => {
    studio.renderError = "Out of memory";
    updateMixbar(el, studio, false, false);
    expect(el.state.textContent).toBe("Out of memory");
    expect(classes(el.state)).toEqual(["mix-state", "error"]);
  });

  it("offers the downloads of a current render", () => {
    studio.output = output("blob:mp3");
    updateMixbar(el, studio, true, false);
    expect(el.mp3.hidden).toBe(false);
    expect(el.mp3.href).toBe("blob:mp3");
    expect(el.mp3.download).toBe("medley.mp3");
    expect(el.wav.href).toBe("blob:wav");
    expect(el.wav.download).toBe("medley.wav");
    expect(el.play.disabled).toBe(false);
    expect(classes(el.overview)).toContain("seekable");
    expect(el.state.textContent).toBe("");
    expect(classes(el.state)).toEqual(["mix-state"]);
  });

  it("hides the MP3 link when there is no MP3", () => {
    studio.output = output(null);
    updateMixbar(el, studio, true, false);
    expect(el.mp3.hidden).toBe(true);
    expect(el.wav.hidden).toBe(false);
  });

  it("warns that an older render no longer matches", () => {
    studio.output = output("blob:mp3");
    updateMixbar(el, studio, false, false);
    expect(el.render.textContent).toBe("Render again");
    expect(el.state.textContent).toBe("Changed since the last render");
    expect(classes(el.state)).toEqual(["mix-state", "warn"]);
    expect(el.mp3.hidden).toBe(true);
    expect(el.play.disabled).toBe(true);
  });

  it.each([
    [true, "Pause mix"],
    [false, "Play mix"],
  ])("labels the play button for playing = %s", (playing, label) => {
    studio.output = output("blob:mp3");
    updateMixbar(el, studio, true, playing);
    expect(el.play.getAttribute("aria-label")).toBe(label);
    expect(el.play.classList.contains("playing")).toBe(playing);
  });
});

describe("updatePlayhead", () => {
  it("shows the time and moves the head along a current mix", () => {
    studio.plan = planFixture(["a", "b"]);
    updateMixbar(el, studio, true, false);
    updatePlayhead(el, 75, 300, true);
    const head = el.overview.querySelector<HTMLElement>(".ov-head");
    expect(el.time.textContent).toBe("1:15 / 5:00");
    expect(head?.style.left).toBe("25%");
    expect(head?.hidden).toBe(false);
  });

  it("hides the head of a mix that is out of date", () => {
    studio.plan = planFixture(["a", "b"]);
    updateMixbar(el, studio, false, false);
    updatePlayhead(el, 0, 300, false);
    expect(el.overview.querySelector<HTMLElement>(".ov-head")?.hidden).toBe(true);
  });

  it("shows zero with nothing to play and no head to move", () => {
    updateMixbar(el, studio, false, false);
    updatePlayhead(el, 0, 0, false);
    expect(el.time.textContent).toBe("0:00");
  });
});
