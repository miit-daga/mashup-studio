import { playQuietly } from "./host";

/**
 * Plays one song's original audio: its kept section (Play section) or from a clicked point of
 * its waveform. While it plays it watches the clock every frame, to stop on the section's end.
 */
export class SectionPlayer {
  /** The row key of the song playing, or null. */
  playing: string | null = null;
  private stopAt: number | null = null;
  private frame = 0;

  constructor(
    private readonly emit: () => void,
    readonly audio: HTMLAudioElement = new Audio(),
  ) {
    // Browsers fire `pause` a moment after pause(); by then another song may have started.
    const settled = (): void => {
      if (audio.paused) this.stopped();
    };
    audio.addEventListener("pause", settled);
    audio.addEventListener("ended", settled);
  }

  /** Plays `url` (song `key`) from `from` seconds, pausing at `stopAt` when given. */
  play(key: string, url: string, from: number, stopAt: number | null): void {
    if (this.audio.src !== url) this.audio.src = url;
    this.playing = key;
    this.stopAt = stopAt;
    this.audio.currentTime = from;
    playQuietly(this.audio, () => {
      this.stopped();
    });
    this.emit();
    this.watch();
  }

  pause(): void {
    this.audio.pause();
    this.stopped();
  }

  /** Where the song playing is, in seconds; null when `key` is not the one playing. */
  positionOf(key: string): number | null {
    return this.playing === key ? this.audio.currentTime : null;
  }

  private stopped(): void {
    cancelAnimationFrame(this.frame);
    if (this.playing === null) return;
    this.playing = null;
    this.emit();
  }

  private watch(): void {
    cancelAnimationFrame(this.frame);
    this.frame = requestAnimationFrame(() => {
      if (this.playing === null) return;
      if (this.stopAt !== null && this.audio.currentTime >= this.stopAt) this.pause();
      else this.watch();
    });
  }
}
