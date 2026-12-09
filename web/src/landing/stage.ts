import { find, make } from "../ui/dom";
import { formatTime } from "../ui/model";
import type { Medley } from "./medley-data";
import {
  clamp,
  describe,
  gainY,
  LANES,
  loudest,
  range,
  songPaths,
  speedRamp,
  VIEW,
} from "./stage-math";

/** The landing page's one scroll moment: the sample medley plays as the visitor scrolls. */

const SVG_NS = "http://www.w3.org/2000/svg";
const WINDOW = [0.04, 0.94] as const;
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

function svgPath(d: string): SVGPathElement {
  const path = document.createElementNS(SVG_NS, "path");
  path.setAttribute("d", d);
  return path;
}

function drawStatic(stage: HTMLElement, data: Medley): void {
  const dim = find(stage, ".w-dim", SVGGElement);
  const lit = find(stage, ".w-lit", SVGGElement);
  const gains = find(stage, ".g-lit", SVGGElement);
  const labels = find(stage, ".mix-labels", HTMLElement);
  const table = find(stage, ".mix-table", HTMLTableSectionElement);
  for (const [i, song] of data.songs.entries()) {
    const lane = LANES[i % 2] ?? LANES[0];
    const paths = songPaths(song.amp, song.gain, lane);
    if (paths === null) continue;
    dim.append(svgPath(paths.wave));
    lit.append(svgPath(paths.wave));
    gains.append(svgPath(paths.gain));
    const label = make("span", "", String(i + 1));
    label.append(make("span", "lab-name", ` ${song.title}`));
    label.style.left = `${String((song.on / data.duration) * 100)}%`;
    label.style.top = `${String(((lane - 86) / VIEW.height) * 100)}%`;
    labels.append(label);
    const row = make("tr");
    for (const text of [
      song.title,
      `${formatTime(song.start, 0)} to ${formatTime(song.end, 0)}`,
      `${formatTime(song.on, 0)} to ${formatTime(song.off, 0)}`,
    ]) {
      row.append(make("td", "", text));
    }
    table.append(row);
  }
  const switches = find(stage, ".mix-switches", HTMLElement);
  for (const tr of data.transitions) {
    const line = make("span");
    line.style.left = `${String((tr.at / data.duration) * 100)}%`;
    switches.append(line);
  }
  find(stage, ".total", HTMLElement).textContent = formatTime(data.duration, 0);
}

interface Layout {
  width: number;
  height: number;
  top: number;
  length: number;
}

/** Draws the stage at a given mix time (playhead, played waveform, rider, clock, caption). */
function makeDrawer(stage: HTMLElement, data: Medley, layout: Layout): (t: number) => void {
  const clip = find(stage, ".played-rect", SVGRectElement);
  const playhead = find(stage, ".playhead", HTMLElement);
  const rider = find(stage, ".rider", HTMLElement);
  const clock = find(stage, ".clock", HTMLElement);
  const title = find(stage, ".step-title", HTMLElement);
  const body = find(stage, ".step-body", HTMLElement);
  const bars = [...stage.querySelectorAll(".step-bars li")];
  let caption = "";
  return (t) => {
    const x = clamp(t / data.duration);
    const point = clamp(Math.round(x * (data.points - 1)), 0, data.points - 1);
    clip.setAttribute("width", String(x * VIEW.width));
    playhead.style.transform = `translate3d(${String(x * layout.width)}px, 0, 0)`;
    const top = loudest(data, point);
    const y = (gainY(LANES[top.index % 2] ?? LANES[0], top.gain) / VIEW.height) * layout.height;
    rider.style.transform = `translate3d(${String(x * layout.width)}px, ${String(y)}px, 0)`;
    clock.textContent = formatTime(t, 0);
    const next = describe(data, t);
    if (next.key === caption) return;
    caption = next.key;
    title.textContent = next.title;
    body.textContent = next.body;
    for (const [i, bar] of bars.entries()) bar.classList.toggle("on", i < next.bars);
  };
}

/** Starts buffering the example once its section is about a screen away, so Play starts at once. */
function warmWhenNear(stage: HTMLElement, audio: HTMLAudioElement): void {
  const observer = new IntersectionObserver(
    (entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      audio.preload = "auto";
      observer.disconnect();
    },
    { rootMargin: "100% 0px" },
  );
  observer.observe(stage);
}

const PLAYER_TEXT = {
  paused: ["Play the example", "Play the example medley"],
  loading: ["Loading…", "Loading the example medley"],
  playing: ["Pause", "Pause the example medley"],
} as const;

/** The example's audio: while it plays, the stage follows the music instead of the scroll. */
function bindPlayer(
  stage: HTMLElement,
  drawAt: (t: number) => void,
  startAt: () => number,
): HTMLAudioElement {
  const audio = new Audio(stage.dataset["audio"] ?? "");
  audio.preload = "metadata";
  const button = find(stage, ".play-example", HTMLButtonElement);
  // On a slow connection "play" fires long before any sound: show loading until "playing".
  let loading = false;
  const label = (): void => {
    let state: keyof typeof PLAYER_TEXT = loading ? "loading" : "playing";
    if (audio.paused) state = "paused";
    button.textContent = PLAYER_TEXT[state][0];
    button.setAttribute("aria-label", PLAYER_TEXT[state][1]);
    button.setAttribute("aria-busy", String(state === "loading"));
  };
  const setLoading = (value: boolean): void => {
    loading = value;
    label();
  };
  const follow = (): void => {
    if (audio.paused) return;
    drawAt(audio.currentTime);
    requestAnimationFrame(follow);
  };
  button.addEventListener("click", () => {
    if (!audio.paused) {
      audio.pause();
      return;
    }
    setLoading(true);
    const from = startAt();
    if (from > 0) audio.currentTime = from;
    audio.play().then(
      () => requestAnimationFrame(follow),
      () => {
        audio.pause();
        setLoading(false);
      },
    );
  });
  audio.addEventListener("waiting", () => {
    setLoading(true);
  });
  audio.addEventListener("playing", () => {
    setLoading(false);
  });
  for (const event of ["play", "pause", "ended"]) audio.addEventListener(event, label);
  return audio;
}

export function runStage(stage: HTMLElement, data: Medley): void {
  drawStatic(stage, data);
  const timeAt = speedRamp(
    data.duration,
    data.transitions.map((t) => t.at),
  );
  const map = find(stage, ".mixmap", HTMLElement);
  // Layout is read on resize only, never inside the frame loop.
  const layout: Layout = { width: 0, height: 0, top: 0, length: 1 };
  const drawAt = makeDrawer(stage, data, layout);
  let lastTime = 0;
  const draw = (progress: number): void => {
    lastTime = timeAt(range(progress, WINDOW[0], WINDOW[1]));
    drawAt(lastTime);
  };
  const audio = bindPlayer(stage, drawAt, () => (lastTime >= data.duration - 1 ? 0 : lastTime));
  warmWhenNear(stage, audio);
  const measure = (): void => {
    Object.assign(layout, {
      width: map.clientWidth,
      height: map.clientHeight,
      top: stage.getBoundingClientRect().top + window.scrollY,
      length: Math.max(1, stage.offsetHeight - window.innerHeight),
    });
    drawAt(audio.paused ? lastTime : audio.currentTime);
  };
  measure();
  new ResizeObserver(measure).observe(document.body);
  draw(0);
  startLoop(layout, draw, () => !audio.paused);
}

/** Follows the scroll position every frame while the stage is on screen and nothing is playing. */
function startLoop(layout: Layout, draw: (progress: number) => void, playing: () => boolean): void {
  let shown = -1;
  const frame = (): void => {
    const y = window.scrollY;
    const visible =
      y + window.innerHeight > layout.top && y < layout.top + layout.length + window.innerHeight;
    if (playing()) shown = -1;
    else if (visible) {
      const target = clamp((y - layout.top) / layout.length);
      // Light smoothing on the playhead only; none for visitors who asked for reduced motion.
      const next = reduced || shown < 0 ? target : shown + (target - shown) * 0.18;
      if (Math.abs(next - shown) > 0.00005) {
        shown = Math.abs(next - target) < 0.0002 ? target : next;
        draw(shown);
      }
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
