import type { Plan } from "../engine/types";
import { find, make } from "./dom";
import { formatTime } from "./model";
import { COLORS } from "./song-view";
import type { Studio } from "./studio";

/** The fixed bar at the bottom: mix overview, play/pause, render, downloads. */

export interface MixbarElements {
  readonly overview: HTMLElement;
  readonly play: HTMLButtonElement;
  readonly time: HTMLElement;
  readonly state: HTMLElement;
  readonly mp3: HTMLAnchorElement;
  readonly wav: HTMLAnchorElement;
  readonly render: HTMLButtonElement;
}

export function mixbarElements(): MixbarElements {
  return {
    overview: find(document, "#overview", HTMLElement),
    play: find(document, "#btn-play-mix", HTMLButtonElement),
    time: find(document, "#mix-time", HTMLElement),
    state: find(document, "#mix-state", HTMLElement),
    mp3: find(document, "#dl-mp3", HTMLAnchorElement),
    wav: find(document, "#dl-wav", HTMLAnchorElement),
    render: find(document, "#btn-render", HTMLButtonElement),
  };
}

function block(className: string, left: number, width: number, top: number): HTMLElement {
  const node = make("div", className);
  Object.assign(node.style, {
    left: `${String(left)}px`,
    width: `${String(Math.max(1, width))}px`,
    top: `${String(top)}px`,
  });
  return node;
}

function drawOverview(overview: HTMLElement, plan: Plan): void {
  const width = overview.clientWidth || 800;
  const sx = (t: number): number => (t / plan.duration) * width;
  for (const song of plan.songs) {
    const top = song.index % 2 === 0 ? 2 : 20;
    const color = COLORS[song.index % COLORS.length] ?? "#a3a29a";
    const audibleTo = song.outStart + (song.inEnd - song.inStart) / song.rate;
    const fade = block("ov-fade", sx(song.outStart), sx(audibleTo) - sx(song.outStart), top);
    fade.style.background = color;
    const main = block("ov-block", sx(song.outOn), sx(song.outOff) - sx(song.outOn), top);
    main.style.background = color;
    main.textContent = `${String(song.index + 1)}  ${song.title}`;
    overview.append(fade, main);
  }
  for (const t of plan.transitions) overview.append(block("ov-switch", sx(t.switchAt), 1, 0));
  overview.append(make("div", "ov-head"));
}

export function updateMixbar(
  el: MixbarElements,
  studio: Studio,
  current: boolean,
  playing: boolean,
): void {
  el.overview.replaceChildren();
  el.overview.classList.toggle("seekable", current);
  if (studio.plan === null)
    el.overview.append(make("div", "ov-empty", studio.planProblem ?? "Add songs to see the mix"));
  else drawOverview(el.overview, studio.plan);
  el.render.disabled = studio.plan === null || studio.rendering !== null;
  el.render.textContent = studio.output !== null && !current ? "Render again" : "Render mix";
  el.play.disabled = !current;
  el.play.classList.toggle("playing", playing);
  el.play.setAttribute("aria-label", playing ? "Pause mix" : "Play mix");
  for (const [link, url, name] of [
    [el.mp3, studio.output?.mp3Url ?? null, "medley.mp3"],
    [el.wav, studio.output?.wavUrl ?? null, "medley.wav"],
  ] as const) {
    link.hidden = !current || url === null;
    if (url !== null) Object.assign(link, { href: url, download: name });
  }
  el.state.className = "mix-state";
  el.state.textContent = stateText(studio, current);
  if (studio.renderError !== null) el.state.classList.add("error");
  else if (studio.output !== null && !current) el.state.classList.add("warn");
}

function stateText(studio: Studio, current: boolean): string {
  if (studio.rendering !== null)
    return `${studio.rendering.message}… ${String(Math.round(studio.rendering.fraction * 100))}%`;
  if (studio.renderError !== null) return studio.renderError;
  if (studio.output !== null && !current) return "Changed since the last render";
  if (studio.output === null && studio.plan !== null) return "Not rendered yet";
  return "";
}

export function updatePlayhead(
  el: MixbarElements,
  seconds: number,
  total: number,
  current: boolean,
): void {
  el.time.textContent = total > 0 ? `${formatTime(seconds, 0)} / ${formatTime(total, 0)}` : "0:00";
  const head = el.overview.querySelector(".ov-head");
  if (head instanceof HTMLElement) {
    head.hidden = !current;
    head.style.left = `${String((seconds / (total || 1)) * 100)}%`;
  }
}
