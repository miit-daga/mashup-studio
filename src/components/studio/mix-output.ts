import type { Rendered } from "@/boundary/engine-client";
import { reportError } from "@/boundary/log";
import { playQuietly, type StudioHost } from "./host";

/**
 * The rendered medley: rendering it with progress, playing and seeking it, previews of single
 * transitions, and the practice speed with its slowed copy (same pitch, slower tempo).
 */

export const SPEEDS = [1, 0.9, 0.8, 0.75, 0.6] as const;
export type Speed = (typeof SPEEDS)[number];

const objectUrl = (bytes: Uint8Array, type: string): string =>
  URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type }));

export class MixOutput {
  /** True while a transition preview renders; a second one waits for it. */
  previewBusy = false;
  /** True while the rendered medley plays. */
  playing = false;

  constructor(
    private readonly host: StudioHost,
    readonly mixAudio: HTMLAudioElement = new Audio(),
    readonly previewAudio: HTMLAudioElement = new Audio(),
  ) {
    mixAudio.addEventListener("play", () => {
      this.setPlaying();
    });
    mixAudio.addEventListener("pause", () => {
      this.setPlaying();
    });
    mixAudio.addEventListener("ended", () => {
      this.setPlaying();
    });
    this.applyRate();
  }

  private setPlaying(): void {
    if (this.playing === !this.mixAudio.paused) return;
    this.playing = !this.mixAudio.paused;
    this.host.emit();
  }

  /** The last render matches the songs and settings as they are now. */
  isCurrent(): boolean {
    const output = this.host.studio.output;
    return output !== null && output.key === this.host.projectKey();
  }

  stop(): void {
    this.mixAudio.pause();
    this.previewAudio.pause();
  }

  async render(): Promise<void> {
    const { studio, engine } = this.host;
    const project = this.host.project();
    if (project === null || studio.rendering !== null) return;
    const key = this.host.projectKey();
    this.host.stopAll();
    studio.rendering = { fraction: 0, message: "Starting" };
    studio.renderError = null;
    this.host.emit();
    try {
      const result = await engine.render(project, null, (fraction, message) => {
        studio.rendering = { fraction, message };
        this.host.emit();
      });
      this.useRender(result, key);
    } catch (error: unknown) {
      reportError("render", error);
      studio.renderError = error instanceof Error ? error.message : "Render failed.";
    }
    studio.rendering = null;
    this.host.emit();
  }

  private useRender(result: Rendered, key: string): void {
    const { studio } = this.host;
    for (const url of [studio.output?.wavUrl, studio.output?.mp3Url]) {
      if (url !== undefined && url !== null) URL.revokeObjectURL(url);
    }
    const wavUrl = objectUrl(result.wav, "audio/wav");
    const mp3Url = result.mp3 === null ? null : objectUrl(result.mp3, "audio/mpeg");
    studio.output = {
      key,
      wavUrl,
      mp3Url,
      duration: result.duration,
      lufs: result.lufs,
      peakDb: result.peakDb,
    };
    this.mixAudio.src = mp3Url ?? wavUrl;
    // A new source resets the rate.
    this.applyRate();
  }

  togglePlay(): void {
    if (!this.isCurrent()) return;
    if (this.mixAudio.paused) {
      this.host.stopAll();
      playQuietly(this.mixAudio);
    } else this.mixAudio.pause();
  }

  /** Jumps to `fraction` (0–1) of the rendered medley and plays from there. */
  seek(fraction: number): void {
    const output = this.host.studio.output;
    if (output === null || !this.isCurrent()) return;
    this.mixAudio.currentTime = Math.min(1, Math.max(0, fraction)) * output.duration;
    if (this.mixAudio.paused) {
      this.host.stopAll();
      playQuietly(this.mixAudio);
    }
  }

  /** Renders the window around transition `index` and plays it. */
  async preview(index: number): Promise<void> {
    const project = this.host.project();
    if (project === null || this.previewBusy) return;
    this.previewBusy = true;
    this.host.emit();
    try {
      const result = await this.host.engine.render(project, index);
      this.host.stopAll();
      URL.revokeObjectURL(this.previewAudio.src);
      this.previewAudio.src = objectUrl(result.wav, "audio/wav");
      await this.previewAudio.play();
    } catch (error: unknown) {
      this.host.toast({
        title: error instanceof Error ? error.message : "Preview failed.",
        kind: "error",
      });
    }
    this.previewBusy = false;
    this.host.emit();
  }

  setSpeed(speed: Speed): void {
    this.host.studio.speed = speed;
    this.applyRate();
    this.host.emit();
  }

  private applyRate(): void {
    const audio = this.mixAudio;
    audio.preservesPitch = true;
    audio.defaultPlaybackRate = this.host.studio.speed;
    audio.playbackRate = this.host.studio.speed;
  }

  /** A slowed copy exists for the current songs, settings and speed. */
  practiceReady(): boolean {
    const { practice, speed } = this.host.studio;
    return practice?.key === this.host.projectKey() && practice.speed === speed;
  }

  async makePracticeCopy(): Promise<void> {
    const { studio, engine } = this.host;
    const project = this.host.project();
    if (project === null || studio.rendering !== null) return;
    const key = this.host.projectKey();
    const speed = studio.speed;
    studio.rendering = { fraction: 0, message: "Starting" };
    studio.renderError = null;
    this.host.emit();
    try {
      const progress = (fraction: number, message: string): void => {
        studio.rendering = { fraction, message };
        this.host.emit();
      };
      const result = await engine.render(project, null, progress, speed);
      if (studio.practice !== null) URL.revokeObjectURL(studio.practice.url);
      const mp3 = result.mp3 !== null;
      const url = objectUrl(result.mp3 ?? result.wav, mp3 ? "audio/mpeg" : "audio/wav");
      studio.practice = { key, speed, url, extension: mp3 ? "mp3" : "wav" };
    } catch (error: unknown) {
      reportError("practice copy", error);
      studio.renderError = error instanceof Error ? error.message : "Render failed.";
    }
    studio.rendering = null;
    this.host.emit();
  }
}
