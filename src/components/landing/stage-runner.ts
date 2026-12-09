import { formatTime } from "@/lib/time";
import type { Medley } from "./medley-data";
import {
  type Caption,
  clamp,
  describe,
  gainY,
  LANES,
  loudest,
  range,
  shareAt,
  speedRamp,
  VIEW,
} from "./stage-math";

/**
 * The example medley's frame loop. While the music plays the stage follows the music; otherwise
 * it follows the scroll position through the pinned section. Everything that moves every frame is
 * written straight to the elements; only the caption, which changes a few times, goes through
 * React.
 */

/** Scroll progress outside this window holds the first or the last frame. */
const WINDOW = [0.04, 0.94] as const;

export interface StageNodes {
  /** The tall section the panel is pinned in; its scroll length is the mix. */
  readonly section: HTMLElement;
  /** The waveform area: the playhead and rider move across its width. */
  readonly map: HTMLElement;
  readonly played: SVGRectElement;
  readonly playhead: HTMLElement;
  readonly rider: HTMLElement;
  readonly clock: HTMLElement;
  readonly audio: HTMLAudioElement;
}

interface Layout {
  width: number;
  height: number;
  top: number;
  length: number;
}

export interface StageOptions {
  readonly onCaption: (caption: Caption) => void;
  /** Jump straight to the scroll position instead of easing the playhead toward it. */
  readonly reduced: boolean;
}

/** Draws the stage at a given mix time (playhead, played waveform, rider, clock, caption). */
function makeDrawer(
  nodes: StageNodes,
  data: Medley,
  layout: Layout,
  onCaption: StageOptions["onCaption"],
) {
  let caption = "";
  return (t: number): void => {
    const x = clamp(t / data.duration);
    const point = clamp(Math.round(x * (data.points - 1)), 0, data.points - 1);
    nodes.played.setAttribute("width", String(x * VIEW.width));
    nodes.playhead.style.transform = `translate3d(${String(x * layout.width)}px, 0, 0)`;
    const top = loudest(data, point);
    const y = (gainY(LANES[top.index % 2] ?? LANES[0], top.gain) / VIEW.height) * layout.height;
    nodes.rider.style.transform = `translate3d(${String(x * layout.width)}px, ${String(y)}px, 0)`;
    const clock = formatTime(t, 0);
    if (nodes.clock.textContent !== clock) {
      nodes.clock.textContent = clock;
      // The map is also a slider: its value follows the playhead, a second at a time.
      nodes.map.setAttribute("aria-valuenow", String(Math.round(t)));
      nodes.map.setAttribute("aria-valuetext", `${clock} of ${formatTime(data.duration, 0)}`);
    }
    const next = describe(data, t);
    if (next.key === caption) return;
    caption = next.key;
    onCaption(next);
  };
}

export interface RunningStage {
  /** Where Play starts: where the scroll left the mix, or the top once it reached the end. */
  readonly resumeAt: () => number;
  /** Moves the playhead to mix time `t`: the music while it plays, else the scroll position. */
  readonly seek: (t: number) => void;
  /** Mix time the playhead shows now. */
  readonly now: () => number;
  /** Length of the mix in seconds. */
  readonly duration: number;
  readonly stop: () => void;
}

/** Starts the frame loop; `stop` ends it and lets go of the observers. */
export function runStage(nodes: StageNodes, data: Medley, options: StageOptions): RunningStage {
  const timeAt = speedRamp(
    data.duration,
    data.transitions.map((t) => t.at),
  );
  // Layout is read on resize only, never inside the frame loop.
  const layout: Layout = { width: 0, height: 0, top: 0, length: 1 };
  const drawAt = makeDrawer(nodes, data, layout, options.onCaption);
  const { audio } = nodes;
  let lastTime = 0;
  const measure = (): void => {
    Object.assign(layout, {
      width: nodes.map.clientWidth,
      height: nodes.map.clientHeight,
      top: nodes.section.getBoundingClientRect().top + window.scrollY,
      length: Math.max(1, nodes.section.offsetHeight - window.innerHeight),
    });
    drawAt(audio.paused ? lastTime : audio.currentTime);
  };
  measure();
  const resize = new ResizeObserver(measure);
  resize.observe(document.body);
  const draw = (progress: number): void => {
    lastTime = timeAt(range(progress, WINDOW[0], WINDOW[1]));
    drawAt(lastTime);
  };
  draw(0);
  const control = { snap: false };
  const stopLoop = startLoop(layout, draw, { ...options, audio, drawAt, control });
  const seek = (t: number): void => {
    const time = clamp(t, 0, data.duration);
    drawAt(time);
    if (!audio.paused) {
      audio.currentTime = time;
      return;
    }
    // Paused, the scroll position is the playhead: move it, so scrolling carries on from here.
    lastTime = time;
    control.snap = true;
    const progress = WINDOW[0] + shareAt(timeAt, time) * (WINDOW[1] - WINDOW[0]);
    window.scrollTo({ top: layout.top + progress * layout.length, behavior: "instant" });
  };
  return {
    resumeAt: () => (lastTime >= data.duration - 1 ? 0 : lastTime),
    seek,
    now: () => (audio.paused ? lastTime : audio.currentTime),
    duration: data.duration,
    stop: () => {
      stopLoop();
      resize.disconnect();
    },
  };
}

interface LoopParts {
  readonly reduced: boolean;
  readonly audio: HTMLAudioElement;
  readonly drawAt: (t: number) => void;
  /** Set by a drag: show the next scroll position at once instead of easing toward it. */
  readonly control: { snap: boolean };
}

/** Every frame: follow the music while it plays, else the scroll while the stage is on screen. */
function startLoop(layout: Layout, draw: (progress: number) => void, parts: LoopParts): () => void {
  let shown = -1;
  let frameId = 0;
  const frame = (): void => {
    const y = window.scrollY;
    const visible =
      y + window.innerHeight > layout.top && y < layout.top + layout.length + window.innerHeight;
    if (!parts.audio.paused) {
      shown = -1;
      parts.drawAt(parts.audio.currentTime);
    } else if (visible) {
      const target = clamp((y - layout.top) / layout.length);
      // Light smoothing on the playhead only; none for visitors who asked for reduced motion.
      const jump = parts.reduced || shown < 0 || parts.control.snap;
      parts.control.snap = false;
      const next = jump ? target : shown + (target - shown) * 0.18;
      if (Math.abs(next - shown) > 0.00005) {
        shown = Math.abs(next - target) < 0.0002 ? target : next;
        draw(shown);
      }
    }
    frameId = requestAnimationFrame(frame);
  };
  frameId = requestAnimationFrame(frame);
  return () => {
    cancelAnimationFrame(frameId);
  };
}

/** Starts buffering the example once its section is about a screen away, so Play starts at once. */
export function warmWhenNear(section: HTMLElement, audio: HTMLAudioElement): () => void {
  const observer = new IntersectionObserver(
    (entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      audio.preload = "auto";
      observer.disconnect();
    },
    { rootMargin: "100% 0px" },
  );
  observer.observe(section);
  return () => {
    observer.disconnect();
  };
}
