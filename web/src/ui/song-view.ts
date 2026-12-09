import type { SongPlan, TransitionPlan } from "../engine/types";
import { cloneTemplate, find, make } from "./dom";
import { formatTime, parseTime, type Row } from "./model";
import type { Studio } from "./studio";

/** Song cards and the transition rows between them. */

export const COLORS = [
  "#6ea8fe",
  "#f2a65a",
  "#5fc48a",
  "#e07fa4",
  "#b39cf2",
  "#d9c35a",
  "#5ec4c7",
  "#e38b6a",
];
const TYPE_NAMES: Record<TransitionPlan["type"], string> = {
  fade: "crossfade",
  blend: "blend",
  filter: "filter sweep",
  echo: "echo out",
  cut: "cut",
};

export interface SongActions {
  readonly file: (index: number, file: File) => void;
  readonly youtube: (index: number, url: string) => void;
  readonly move: (index: number, by: number) => void;
  readonly remove: (index: number) => void;
  readonly edit: (index: number, patch: Partial<Row>) => void;
  readonly playSection: (index: number) => void;
  readonly preview: (index: number) => void;
  readonly suggest: (index: number) => void;
}

function bindSource(card: HTMLElement, index: number, actions: SongActions): void {
  const input = find(card, ".in-file", HTMLInputElement);
  input.addEventListener("change", () => {
    const file = input.files?.[0];
    if (file !== undefined) actions.file(index, file);
  });
  const drop = find(card, ".drop", HTMLElement);
  drop.addEventListener("dragover", (event) => {
    event.preventDefault();
    drop.classList.add("over");
  });
  drop.addEventListener("dragleave", () => {
    drop.classList.remove("over");
  });
  drop.addEventListener("drop", (event) => {
    event.preventDefault();
    drop.classList.remove("over");
    const file = event.dataTransfer?.files[0];
    if (file !== undefined) actions.file(index, file);
  });
  const url = find(card, ".in-url", HTMLInputElement);
  find(card, ".act-fetch", HTMLButtonElement).addEventListener("click", () => {
    actions.youtube(index, url.value);
  });
}

const TIME_FIELDS = [
  [".in-start", "start"],
  [".in-end", "end"],
] as const;

function bindTimes(card: HTMLElement, row: Row, index: number, actions: SongActions): void {
  find(card, ".act-suggest", HTMLButtonElement).addEventListener("click", () => {
    actions.suggest(index);
  });
  for (const [selector, field] of TIME_FIELDS) {
    const input = find(card, selector, HTMLInputElement);
    input.value = row[field];
    input.addEventListener("input", () => {
      input.classList.toggle(
        "invalid",
        input.value.trim() !== "" && parseTime(input.value) === null,
      );
      actions.edit(index, { [field]: input.value });
    });
  }
}

function semitoneLabel(s: number): string {
  if (s === 0) return "None";
  const size = Math.abs(s);
  return `${s > 0 ? "+" : "−"}${String(size)} semitone${size > 1 ? "s" : ""}`;
}

const KINDS = ["fade", "blend", "filter", "echo", "cut"] as const;

function bindAdjust(card: HTMLElement, row: Row, index: number, actions: SongActions): void {
  const pitch = find(card, ".in-pitch", HTMLSelectElement);
  for (let s = -6; s <= 6; s++) {
    pitch.append(new Option(semitoneLabel(s), String(s)));
  }
  pitch.value = String(row.pitch);
  pitch.addEventListener("change", () => {
    actions.edit(index, { pitch: Number(pitch.value) });
  });
  const mult = find(card, ".in-mult", HTMLSelectElement);
  mult.value = row.tempoMult === null ? "" : String(row.tempoMult);
  mult.addEventListener("change", () => {
    const value = Number(mult.value);
    actions.edit(index, { tempoMult: value === 0.5 || value === 1 || value === 2 ? value : null });
  });
  const phase = find(card, ".in-phase", HTMLSelectElement);
  phase.value = row.barPhase === null ? "" : String(row.barPhase);
  phase.addEventListener("change", () => {
    actions.edit(index, { barPhase: phase.value === "" ? null : Number(phase.value) });
  });
  const keep = find(card, ".in-keep", HTMLInputElement);
  keep.checked = row.keepTempo;
  keep.addEventListener("change", () => {
    actions.edit(index, { keepTempo: keep.checked });
  });
}

export function buildSongCard(
  row: Row,
  index: number,
  total: number,
  actions: SongActions,
): HTMLElement {
  const card = cloneTemplate("tpl-song");
  card.dataset["index"] = String(index);
  const num = find(card, ".song-num", HTMLElement);
  num.textContent = String(index + 1);
  num.style.setProperty("--c", COLORS[index % COLORS.length] ?? "#a3a29a");
  find(card, ".in-url", HTMLInputElement).value = row.source === "youtube" ? row.origin : "";
  bindSource(card, index, actions);
  bindTimes(card, row, index, actions);
  bindAdjust(card, row, index, actions);
  const up = find(card, ".act-up", HTMLButtonElement);
  const down = find(card, ".act-down", HTMLButtonElement);
  up.disabled = index === 0;
  down.disabled = index === total - 1;
  up.addEventListener("click", () => {
    actions.move(index, -1);
  });
  down.addEventListener("click", () => {
    actions.move(index, 1);
  });
  find(card, ".act-remove", HTMLButtonElement).addEventListener("click", () => {
    actions.remove(index);
  });
  find(card, ".act-play", HTMLButtonElement).addEventListener("click", () => {
    actions.playSection(index);
  });
  return card;
}

function titleNode(studio: Studio, row: Row): HTMLElement {
  const runtime = studio.runtimeOf(row.key);
  if (runtime.status === "ready") return make("span", "", row.title);
  if (runtime.status === "loading") {
    return make(
      "span",
      "status",
      `${runtime.message}… ${String(Math.round(runtime.progress * 100))}%`,
    );
  }
  if (runtime.status === "error" || runtime.status === "missing")
    return make("span", "status error", runtime.message);
  return make("span", "status", "Add a song");
}

function tempoText(plan: SongPlan): string {
  if (plan.matched && Math.abs(plan.rate - 1) > 0.001) {
    return `${(plan.nativeBpm * plan.mult).toFixed(1)} → ${plan.effectiveBpm.toFixed(1)} BPM`;
  }
  return `${plan.nativeBpm.toFixed(1)} BPM`;
}

/** Shows times set elsewhere (loading, a suggestion), leaving a field being typed in alone. */
function syncTimes(card: HTMLElement, row: Row): void {
  for (const [selector, field] of TIME_FIELDS) {
    const input = find(card, selector, HTMLInputElement);
    if (input !== document.activeElement && input.value !== row[field]) input.value = row[field];
  }
}

export function updateSongCard(
  card: HTMLElement,
  studio: Studio,
  row: Row,
  plan: SongPlan | undefined,
): void {
  find(card, ".song-title", HTMLElement).replaceChildren(titleNode(studio, row));
  const runtime = studio.runtimeOf(row.key);
  const analysis = runtime.status === "ready" ? runtime.analysis : null;
  find(card, ".song-body", HTMLElement).hidden = analysis === null;
  syncTimes(card, row);
  find(card, ".act-suggest", HTMLButtonElement).disabled = (analysis?.highlight ?? null) === null;
  find(card, ".song-suggest", HTMLElement).hidden = !runtime.suggested;
  find(card, ".yt", HTMLElement).classList.toggle("off", studio.helperOnline !== true);
  find(card, ".drop-text", HTMLElement).firstChild?.replaceWith(
    row.source === "file" ? `${row.origin}. Drop another file or ` : "Drop an audio file here or ",
  );
  if (analysis === null) return;
  const tempo = find(card, ".f-tempo", HTMLElement);
  tempo.textContent = plan === undefined ? `${analysis.bpm.toFixed(1)} BPM` : tempoText(plan);
  tempo.classList.toggle("warn", plan?.warnings.some((w) => w.includes("too far")) ?? false);
  find(card, ".f-key", HTMLElement).textContent =
    plan === undefined
      ? `${analysis.key.name} (${analysis.key.camelot})`
      : `${plan.key} (${plan.camelot})`;
  find(card, ".f-section", HTMLElement).textContent =
    plan === undefined ? "" : `${formatTime(plan.start)}–${formatTime(plan.end)}`;
  find(card, ".f-mix", HTMLElement).textContent =
    plan === undefined ? "" : `${formatTime(plan.outOn, 0)}–${formatTime(plan.outOff, 0)}`;
  const notes = [...(plan?.warnings ?? [])];
  if (analysis.beatQuality < 0.5)
    notes.push("The beat grid is unsure for this song, so cuts may land off the bar.");
  find(card, ".song-note", HTMLElement).textContent = notes.join(" ");
}

export function buildTransitionRow(
  index: number,
  studio: Studio,
  actions: SongActions,
): HTMLElement {
  const node = cloneTemplate("tpl-trans");
  node.dataset["index"] = String(index);
  const t = studio.saved.transitions[index];
  const type = find(node, ".in-type", HTMLSelectElement);
  const bars = find(node, ".in-bars", HTMLSelectElement);
  const riser = find(node, ".in-riser", HTMLInputElement);
  type.value = t?.type ?? "auto";
  bars.value = String(t?.bars ?? 2);
  riser.checked = t?.riser ?? false;
  const changed = (): void => {
    const value = type.value;
    const kind = KINDS.find((k) => k === value) ?? "auto";
    studio.updateTransition(index, { type: kind, bars: Number(bars.value), riser: riser.checked });
    studio.changed();
  };
  for (const control of [type, bars, riser]) control.addEventListener("change", changed);
  find(node, ".act-preview", HTMLButtonElement).addEventListener("click", () => {
    actions.preview(index);
  });
  return node;
}

export function updateTransitionRow(
  node: HTMLElement,
  plan: TransitionPlan | undefined,
  previewBusy: boolean,
): void {
  const auto = find(node, ".in-type", HTMLSelectElement).options[0];
  if (auto !== undefined)
    auto.textContent = plan?.requested === "auto" ? `Auto (${TYPE_NAMES[plan.type]})` : "Auto";
  find(node, ".act-preview", HTMLButtonElement).disabled = plan === undefined || previewBusy;
  const parts = [...(plan?.warnings ?? [])];
  if (plan !== undefined && plan.type !== "fade" && plan.type !== "cut" && !plan.keyOk)
    parts.push(`Keys clash (${plan.keyFrom} and ${plan.keyTo}).`);
  find(node, ".trans-note", HTMLElement).textContent = parts.join(" ");
}
