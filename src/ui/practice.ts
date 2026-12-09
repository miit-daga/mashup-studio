import type { Engine } from "../boundary/engine-client";
import { reportError } from "../boundary/log";
import type { ProjectInput } from "../engine/types";
import { find } from "./dom";
import type { Studio } from "./studio";

/**
 * Practice speed for people learning a routine: the mix plays slower at the same pitch, and a
 * slowed copy can be rendered and downloaded.
 */

const SPEEDS = [1, 0.9, 0.8, 0.75, 0.6] as const;

export interface PracticeHost {
  readonly studio: Studio;
  readonly engine: Engine;
  readonly mixAudio: HTMLAudioElement;
  /** Identifies the current songs, times and settings; a copy made for another key is stale. */
  readonly projectKey: () => string;
  /** The engine input, or null while a song is missing something. */
  readonly project: () => ProjectInput | null;
  /** Full refresh, and a light one for render progress. */
  readonly refresh: () => void;
  readonly progress: () => void;
}

const percent = (speed: number): string => String(Math.round(speed * 100));

export class Practice {
  private readonly speed = find(document, "#mix-speed", HTMLSelectElement);
  private readonly make = find(document, "#btn-practice", HTMLButtonElement);
  private readonly link = find(document, "#dl-practice", HTMLAnchorElement);

  constructor(private readonly host: PracticeHost) {}

  bind(): void {
    this.speed.addEventListener("change", () => {
      const value = Number(this.speed.value);
      this.host.studio.speed = SPEEDS.find((s) => s === value) ?? 1;
      this.applyRate();
      this.host.refresh();
    });
    this.make.addEventListener("click", () => void this.makeCopy());
    this.applyRate();
  }

  /** Called after the mix audio gets a new source, which resets its rate. */
  applyRate(): void {
    const audio = this.host.mixAudio;
    audio.preservesPitch = true;
    audio.defaultPlaybackRate = this.host.studio.speed;
    audio.playbackRate = this.host.studio.speed;
  }

  private isCurrent(): boolean {
    const { practice, speed } = this.host.studio;
    return practice?.key === this.host.projectKey() && practice.speed === speed;
  }

  update(): void {
    const { studio } = this.host;
    const slowed = studio.speed !== 1;
    const ready = this.isCurrent();
    const pct = percent(studio.speed);
    this.make.hidden = !slowed || ready;
    this.make.disabled = studio.plan === null || studio.rendering !== null;
    this.make.textContent = `Make ${pct}% copy`;
    this.link.hidden = !slowed || !ready;
    if (ready && studio.practice !== null) {
      const { url, extension } = studio.practice;
      Object.assign(this.link, { href: url, download: `medley-${pct}pct.${extension}` });
      this.link.textContent = `Download ${pct}% ${extension.toUpperCase()}`;
    }
  }

  private async makeCopy(): Promise<void> {
    const { studio, engine } = this.host;
    const project = this.host.project();
    if (project === null) return;
    const key = this.host.projectKey();
    const speed = studio.speed;
    studio.rendering = { fraction: 0, message: "Starting" };
    studio.renderError = null;
    this.host.refresh();
    try {
      const result = await engine.render(
        project,
        null,
        (fraction, message) => {
          studio.rendering = { fraction, message };
          this.host.progress();
        },
        speed,
      );
      if (studio.practice !== null) URL.revokeObjectURL(studio.practice.url);
      const mp3 = result.mp3 !== null;
      const bytes = new Uint8Array(result.mp3 ?? result.wav);
      const type = mp3 ? "audio/mpeg" : "audio/wav";
      const url = URL.createObjectURL(new Blob([bytes], { type }));
      studio.practice = { key, speed, url, extension: mp3 ? "mp3" : "wav" };
    } catch (error: unknown) {
      reportError("practice copy", error);
      studio.renderError = error instanceof Error ? error.message : "Render failed.";
    }
    studio.rendering = null;
    this.host.refresh();
  }
}
