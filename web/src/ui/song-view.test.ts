// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { find } from "./dom";
import { DEFAULT_SETTINGS, DEFAULT_TRANSITION, newRow, type Row } from "./model";
import {
  buildSongCard,
  buildTransitionRow,
  type SongActions,
  updateSongCard,
  updateTransitionRow,
} from "./song-view";
import { type RowStatus, Studio } from "./studio";
import { analysisFixture, songPlanFixture, transitionPlanFixture } from "./test-support/fixtures";
import { loadPage } from "./test-support/page";

function fakeActions() {
  return {
    file: vi.fn<SongActions["file"]>(),
    youtube: vi.fn<SongActions["youtube"]>(),
    move: vi.fn<SongActions["move"]>(),
    remove: vi.fn<SongActions["remove"]>(),
    edit: vi.fn<SongActions["edit"]>(),
    playSection: vi.fn<SongActions["playSection"]>(),
    preview: vi.fn<SongActions["preview"]>(),
    suggest: vi.fn<SongActions["suggest"]>(),
  };
}

const el = (root: HTMLElement, selector: string): HTMLElement => find(root, selector, HTMLElement);
const input = (root: HTMLElement, selector: string): HTMLInputElement =>
  find(root, selector, HTMLInputElement);
const select = (root: HTMLElement, selector: string): HTMLSelectElement =>
  find(root, selector, HTMLSelectElement);

/** Sets a control's value (or checkbox state) and fires the event the page listens for. */
function set(target: HTMLInputElement | HTMLSelectElement, type: string, value: string): void {
  target.value = value;
  target.dispatchEvent(new Event(type));
}

const song = (patch: Partial<Row> = {}): Row => ({
  ...newRow(),
  start: "0:05",
  end: "0:35",
  ...patch,
});
const file = new File(["RIFF"], "My_Song.wav", { type: "audio/wav" });

beforeEach(() => {
  loadPage("static/studio/index.html");
});

describe("buildSongCard", () => {
  it("numbers the card in its song colour", () => {
    const card = buildSongCard(song(), 1, 3, fakeActions());
    expect(card.dataset["index"]).toBe("1");
    expect(el(card, ".song-num").textContent).toBe("2");
    expect(el(card, ".song-num").style.getPropertyValue("--c")).toBe("#f2a65a");
  });

  it.each([
    ["youtube", "https://youtu.be/x", "https://youtu.be/x"],
    ["file", "song.mp3", ""],
  ] as const)("shows the link only for a %s song", (source, origin, shown) => {
    const card = buildSongCard(song({ source, origin }), 0, 1, fakeActions());
    expect(input(card, ".in-url").value).toBe(shown);
  });

  it("passes a chosen file on", () => {
    const actions = fakeActions();
    const card = buildSongCard(song(), 2, 3, actions);
    const picker = input(card, ".in-file");
    Object.defineProperty(picker, "files", { value: [file] });
    picker.dispatchEvent(new Event("change"));
    expect(actions.file).toHaveBeenCalledWith(2, file);
  });

  it("does nothing when the file dialog is closed without a file", () => {
    const actions = fakeActions();
    const card = buildSongCard(song(), 0, 1, actions);
    const picker = input(card, ".in-file");
    Object.defineProperty(picker, "files", { value: [] });
    picker.dispatchEvent(new Event("change"));
    expect(actions.file).not.toHaveBeenCalled();
  });

  it("highlights the drop zone while a file is dragged over it and takes the dropped file", () => {
    const actions = fakeActions();
    const card = buildSongCard(song(), 0, 1, actions);
    const drop = el(card, ".drop");
    drop.dispatchEvent(new Event("dragover", { cancelable: true }));
    expect(drop.classList.contains("over")).toBe(true);
    drop.dispatchEvent(new Event("dragleave"));
    expect(drop.classList.contains("over")).toBe(false);
    drop.dispatchEvent(new Event("dragover", { cancelable: true }));
    const dropped = new Event("drop", { cancelable: true });
    Object.defineProperty(dropped, "dataTransfer", { value: { files: [file] } });
    drop.dispatchEvent(dropped);
    expect(dropped.defaultPrevented).toBe(true);
    expect(drop.classList.contains("over")).toBe(false);
    expect(actions.file).toHaveBeenCalledWith(0, file);
  });

  it("ignores a drop without files", () => {
    const actions = fakeActions();
    const card = buildSongCard(song(), 0, 1, actions);
    el(card, ".drop").dispatchEvent(new Event("drop", { cancelable: true }));
    expect(actions.file).not.toHaveBeenCalled();
  });

  it("asks for the YouTube link in the box", () => {
    const actions = fakeActions();
    const card = buildSongCard(song(), 1, 2, actions);
    input(card, ".in-url").value = "https://youtu.be/abc";
    el(card, ".act-fetch").click();
    expect(actions.youtube).toHaveBeenCalledWith(1, "https://youtu.be/abc");
  });

  it("shows the start and end and passes edits on", () => {
    const actions = fakeActions();
    const card = buildSongCard(song(), 0, 1, actions);
    expect(input(card, ".in-start").value).toBe("0:05");
    expect(input(card, ".in-end").value).toBe("0:35");
    set(input(card, ".in-end"), "input", "1:10");
    expect(actions.edit).toHaveBeenCalledWith(0, { end: "1:10" });
  });

  it.each([
    ["1:10", false],
    ["", false],
    ["soon", true],
  ])("marks the time %j as invalid: %s", (value, invalid) => {
    const card = buildSongCard(song(), 0, 1, fakeActions());
    const start = input(card, ".in-start");
    set(start, "input", value);
    expect(start.classList.contains("invalid")).toBe(invalid);
  });

  it("lists key shifts of up to six semitones either way", () => {
    const card = buildSongCard(song({ pitch: -2 }), 0, 1, fakeActions());
    const pitch = select(card, ".in-pitch");
    const labels = [...pitch.options].map((o) => o.textContent);
    expect(labels).toHaveLength(13);
    expect(labels.slice(4, 8)).toEqual(["−2 semitones", "−1 semitone", "None", "+1 semitone"]);
    expect(pitch.value).toBe("-2");
  });

  it.each([
    [".in-pitch", "3", { pitch: 3 }],
    [".in-mult", "2", { tempoMult: 2 }],
    [".in-mult", "0.5", { tempoMult: 0.5 }],
    [".in-mult", "", { tempoMult: null }],
    [".in-phase", "3", { barPhase: 3 }],
    [".in-phase", "", { barPhase: null }],
  ])("edits %s to %j", (selector, value, patch) => {
    const actions = fakeActions();
    const card = buildSongCard(song({ tempoMult: 1, barPhase: 1 }), 0, 1, actions);
    set(select(card, selector), "change", value);
    expect(actions.edit).toHaveBeenCalledWith(0, patch);
  });

  it.each([
    [{ tempoMult: null, barPhase: null }, "", ""],
    [{ tempoMult: 2, barPhase: 3 }, "2", "3"],
  ] as const)("shows the tempo reading and bar start of %j", (patch, mult, phase) => {
    const card = buildSongCard(song(patch), 0, 1, fakeActions());
    expect(select(card, ".in-mult").value).toBe(mult);
    expect(select(card, ".in-phase").value).toBe(phase);
  });

  it("passes on keeping a song's own tempo", () => {
    const actions = fakeActions();
    const card = buildSongCard(song({ keepTempo: true }), 0, 1, actions);
    const keep = input(card, ".in-keep");
    expect(keep.checked).toBe(true);
    keep.checked = false;
    keep.dispatchEvent(new Event("change"));
    expect(actions.edit).toHaveBeenCalledWith(0, { keepTempo: false });
  });

  it.each([
    [0, 3, true, false],
    [1, 3, false, false],
    [2, 3, false, true],
    [0, 1, true, true],
  ])("at %i of %i: up disabled %s, down disabled %s", (index, total, up, down) => {
    const card = buildSongCard(song(), index, total, fakeActions());
    expect(find(card, ".act-up", HTMLButtonElement).disabled).toBe(up);
    expect(find(card, ".act-down", HTMLButtonElement).disabled).toBe(down);
  });

  it("wires the move, remove and play buttons", () => {
    const actions = fakeActions();
    const card = buildSongCard(song(), 1, 3, actions);
    el(card, ".act-up").click();
    el(card, ".act-down").click();
    el(card, ".act-remove").click();
    el(card, ".act-play").click();
    expect(actions.move.mock.calls).toEqual([
      [1, -1],
      [1, 1],
    ]);
    expect(actions.remove).toHaveBeenCalledWith(1);
    expect(actions.playSection).toHaveBeenCalledWith(1);
  });

  it("asks for the suggested part", () => {
    const actions = fakeActions();
    const card = buildSongCard(song(), 2, 3, actions);
    find(card, ".act-suggest", HTMLButtonElement).disabled = false;
    el(card, ".act-suggest").click();
    expect(actions.suggest).toHaveBeenCalledWith(2);
  });
});

describe("updateSongCard", () => {
  const studio = (): Studio =>
    new Studio({ rows: [], transitions: [], settings: DEFAULT_SETTINGS });

  function card(row: Row, status: RowStatus, setup: (s: Studio) => void = () => undefined) {
    const s = studio();
    Object.assign(s.runtimeOf(row.key), {
      status,
      message: "Analyzing",
      progress: 0.4,
      analysis: status === "ready" ? analysisFixture() : null,
    });
    setup(s);
    const node = buildSongCard(row, 0, 1, fakeActions());
    return { node, s };
  }

  it.each([
    ["empty", "Add a song", "status"],
    ["loading", "Analyzing… 40%", "status"],
    ["error", "Analyzing", "status error"],
    ["missing", "Analyzing", "status error"],
    ["ready", "My Song", ""],
  ] as const)("titles a %s song", (status, title, className) => {
    const row = song({ title: "My Song" });
    const { node, s } = card(row, status);
    updateSongCard(node, s, row, undefined);
    const shown = el(node, ".song-title").firstElementChild;
    expect(shown?.textContent).toBe(title);
    expect(shown?.className).toBe(className);
  });

  it.each([
    ["ready", false],
    ["loading", true],
  ] as const)("shows the song's details only when it is ready (%s)", (status, hidden) => {
    const row = song();
    const { node, s } = card(row, status);
    updateSongCard(node, s, row, undefined);
    expect(el(node, ".song-body").hidden).toBe(hidden);
  });

  it.each([
    [true, false],
    [false, true],
    [null, true],
  ])("with the helper online = %s, greys the YouTube box: %s", (online, off) => {
    const row = song();
    const { node, s } = card(row, "empty", (x) => {
      x.helperOnline = online;
    });
    updateSongCard(node, s, row, undefined);
    expect(el(node, ".yt").classList.contains("off")).toBe(off);
  });

  it.each([
    [{ source: "file", origin: "a.mp3" }, "a.mp3. Drop another file or choose one"],
    [{ source: "youtube", origin: "https://youtu.be/x" }, "Drop an audio file here or choose one"],
  ] as const)("words the drop zone for %j", (patch, words) => {
    const row = song(patch);
    const { node, s } = card(row, "empty");
    updateSongCard(node, s, row, undefined);
    expect(el(node, ".drop-text").textContent).toBe(words);
  });

  it("describes a ready song from its analysis before there is a plan", () => {
    const row = song();
    const { node, s } = card(row, "ready");
    updateSongCard(node, s, row, undefined);
    expect(el(node, ".f-tempo").textContent).toBe("120.0 BPM");
    expect(el(node, ".f-key").textContent).toBe("C major (8B)");
    expect(el(node, ".f-section").textContent).toBe("");
    expect(el(node, ".f-mix").textContent).toBe("");
    expect(el(node, ".song-note").textContent).toBe("");
  });

  it("describes a planned song from its plan", () => {
    const row = song();
    const { node, s } = card(row, "ready");
    const plan = songPlanFixture({
      key: "G major",
      camelot: "9B",
      start: 4,
      end: 20.5,
      outOn: 0,
      outOff: 16,
    });
    updateSongCard(node, s, row, plan);
    expect(el(node, ".f-key").textContent).toBe("G major (9B)");
    expect(el(node, ".f-section").textContent).toBe("0:04.00–0:20.50");
    expect(el(node, ".f-mix").textContent).toBe("0:00–0:16");
  });

  it.each([
    [
      { matched: true, rate: 1.05, nativeBpm: 120, mult: 1, effectiveBpm: 126 },
      "120.0 → 126.0 BPM",
    ],
    [{ matched: true, rate: 1, nativeBpm: 120, mult: 1, effectiveBpm: 120 }, "120.0 BPM"],
    [{ matched: false, rate: 1.05, nativeBpm: 86, mult: 2, effectiveBpm: 172 }, "86.0 BPM"],
  ])("shows the tempo of %j as %s", (patch, tempo) => {
    const row = song();
    const { node, s } = card(row, "ready");
    updateSongCard(node, s, row, songPlanFixture(patch));
    expect(el(node, ".f-tempo").textContent).toBe(tempo);
  });

  it("flags a tempo too far from the others and lists the plan's warnings", () => {
    const row = song();
    const { node, s } = card(row, "ready");
    const warnings = ["Tempo is too far from 120 BPM.", "Cut moved to the bar."];
    updateSongCard(node, s, row, songPlanFixture({ warnings }));
    expect(el(node, ".f-tempo").classList.contains("warn")).toBe(true);
    expect(el(node, ".song-note").textContent).toBe(warnings.join(" "));
  });

  it.each([
    [{ start: 30, end: 62 }, false],
    [null, true],
  ])("with a suggested part %j, Suggest a part is disabled: %s", (highlight, disabled) => {
    const row = song();
    const { node, s } = card(row, "ready", (x) => {
      Object.assign(x.runtimeOf(row.key), { analysis: analysisFixture({ highlight }) });
    });
    updateSongCard(node, s, row, undefined);
    expect(find(node, ".act-suggest", HTMLButtonElement).disabled).toBe(disabled);
  });

  it("cannot suggest a part before the song has audio", () => {
    const row = song();
    const { node, s } = card(row, "loading");
    updateSongCard(node, s, row, undefined);
    expect(find(node, ".act-suggest", HTMLButtonElement).disabled).toBe(true);
  });

  it.each([
    [true, false],
    [false, true],
  ])(
    "with times from the suggestion = %s, hides the experimental note: %s",
    (suggested, hidden) => {
      const row = song();
      const { node, s } = card(row, "ready", (x) => {
        x.runtimeOf(row.key).suggested = suggested;
      });
      updateSongCard(node, s, row, undefined);
      expect(el(node, ".song-suggest").hidden).toBe(hidden);
      expect(el(node, ".song-suggest").textContent).toBe(
        "Experimental: picks a loud part that repeats, usually the chorus. Check it by ear.",
      );
    },
  );

  it("shows times set elsewhere, but not in a field being typed in", () => {
    const row = song();
    const { node, s } = card(row, "ready");
    document.body.append(node);
    input(node, ".in-end").focus();
    input(node, ".in-end").value = "0:4";
    updateSongCard(node, s, { ...row, start: "1:02.50", end: "1:34.00" }, undefined);
    expect(input(node, ".in-start").value).toBe("1:02.50");
    expect(input(node, ".in-end").value).toBe("0:4");
  });

  it("warns when the beat grid is unsure", () => {
    const row = song();
    const { node, s } = card(row, "ready", (x) => {
      Object.assign(x.runtimeOf(row.key), { analysis: analysisFixture({ beatQuality: 0.3 }) });
    });
    updateSongCard(node, s, row, undefined);
    expect(el(node, ".song-note").textContent).toBe(
      "The beat grid is unsure for this song, so cuts may land off the bar.",
    );
  });
});

describe("buildTransitionRow", () => {
  const studioWith = (transitions = [DEFAULT_TRANSITION]): Studio =>
    new Studio({ rows: [newRow(), newRow()], transitions, settings: DEFAULT_SETTINGS });

  it("shows the saved transition", () => {
    const studio = studioWith([{ type: "echo", bars: 8, riser: true }]);
    const node = buildTransitionRow(0, studio, fakeActions());
    expect(node.dataset["index"]).toBe("0");
    expect(select(node, ".in-type").value).toBe("echo");
    expect(select(node, ".in-bars").value).toBe("8");
    expect(input(node, ".in-riser").checked).toBe(true);
  });

  it("falls back to an automatic two-bar transition", () => {
    const node = buildTransitionRow(0, studioWith([]), fakeActions());
    expect(select(node, ".in-type").value).toBe("auto");
    expect(select(node, ".in-bars").value).toBe("2");
    expect(input(node, ".in-riser").checked).toBe(false);
  });

  it.each([
    [".in-type", "blend", { type: "blend", bars: 2, riser: false }],
    [".in-type", "sideways", { type: "auto", bars: 2, riser: false }],
    [".in-bars", "16", { type: "auto", bars: 16, riser: false }],
  ])("saves a change of %s to %s", (selector, value, saved) => {
    const studio = studioWith();
    const listener = vi.fn<(structural: boolean) => void>();
    studio.onChange(listener);
    const node = buildTransitionRow(0, studio, fakeActions());
    const target = select(node, selector);
    target.append(new Option(value, value));
    set(target, "change", value);
    expect(studio.saved.transitions[0]).toEqual(saved);
    expect(listener).toHaveBeenCalledWith(false);
  });

  it("saves the riser switch", () => {
    const studio = studioWith();
    const node = buildTransitionRow(0, studio, fakeActions());
    const riser = input(node, ".in-riser");
    riser.checked = true;
    riser.dispatchEvent(new Event("change"));
    expect(studio.saved.transitions[0]?.riser).toBe(true);
  });

  it("asks for a preview of its own transition", () => {
    const actions = fakeActions();
    const node = buildTransitionRow(0, studioWith(), actions);
    find(node, ".act-preview", HTMLButtonElement).disabled = false;
    el(node, ".act-preview").click();
    expect(actions.preview).toHaveBeenCalledWith(0);
  });
});

describe("updateTransitionRow", () => {
  const row = (): HTMLElement =>
    buildTransitionRow(
      0,
      new Studio({ rows: [newRow(), newRow()], transitions: [], settings: DEFAULT_SETTINGS }),
      fakeActions(),
    );

  it.each([
    [{ requested: "auto", type: "echo" }, "Auto (echo out)"],
    [{ requested: "auto", type: "fade" }, "Auto (crossfade)"],
    [{ requested: "cut", type: "cut" }, "Auto"],
  ] as const)("names what Auto picked for %j", (patch, label) => {
    const node = row();
    updateTransitionRow(node, transitionPlanFixture(patch), false);
    expect(select(node, ".in-type").options[0]?.textContent).toBe(label);
  });

  it("can only preview a planned transition while no other preview renders", () => {
    const node = row();
    const preview = find(node, ".act-preview", HTMLButtonElement);
    updateTransitionRow(node, undefined, false);
    expect(preview.disabled).toBe(true);
    expect(select(node, ".in-type").options[0]?.textContent).toBe("Auto");
    updateTransitionRow(node, transitionPlanFixture(), true);
    expect(preview.disabled).toBe(true);
    updateTransitionRow(node, transitionPlanFixture(), false);
    expect(preview.disabled).toBe(false);
  });

  it.each([
    ["blend", false, "Too short. Keys clash (C major and F# major)."],
    ["echo", false, "Too short. Keys clash (C major and F# major)."],
    ["blend", true, "Too short."],
    ["fade", false, "Too short."],
    ["cut", false, "Too short."],
  ] as const)("notes for a %s with keys matching = %s", (type, keyOk, note) => {
    const node = row();
    const plan = transitionPlanFixture({
      type,
      keyOk,
      keyFrom: "C major",
      keyTo: "F# major",
      warnings: ["Too short."],
    });
    updateTransitionRow(node, plan, false);
    expect(el(node, ".trans-note").textContent).toBe(note);
  });
});
