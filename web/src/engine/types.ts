/** Two channels of float samples in [-1, 1] at one sample rate. */
export interface Stereo {
  readonly left: Float32Array;
  readonly right: Float32Array;
  readonly sampleRate: number;
}

export type Mode = "major" | "minor";

export interface KeyEstimate {
  /** Pitch class of the tonic, 0 = C. */
  readonly tonic: number;
  readonly mode: Mode;
  /** "E minor" */
  readonly name: string;
  /** "9A" */
  readonly camelot: string;
  /** Correlation margin between the best and second best key. */
  readonly confidence: number;
}

export type BeatMethod = "grid" | "tracked" | "none";

/** A stretch of a song in seconds. */
export interface Highlight {
  readonly start: number;
  readonly end: number;
}

export interface Analysis {
  readonly duration: number;
  readonly bpm: number;
  /** Beat times in seconds, ascending. */
  readonly beats: readonly number[];
  /** Index (0 to 3) of the first beat that starts a bar; bars start at beats[phase::4]. */
  readonly downbeatPhase: number;
  readonly beatMethod: BeatMethod;
  /** Share of grid beats with a clear onset nearby, 0 to 1. Below 0.5 the UI warns. */
  readonly beatQuality: number;
  readonly key: KeyEstimate;
  /** Integrated loudness (ITU-R BS.1770-4), LUFS. */
  readonly lufs: number;
  /** Max absolute sample per waveform bucket, 0 to 1. */
  readonly peaks: readonly number[];
  readonly peaksPerSecond: number;
  /** Suggested part, usually the chorus; null when the song is too short or has no beat. */
  readonly highlight: Highlight | null;
}

export type TransitionType = "auto" | "fade" | "blend" | "filter" | "echo" | "cut";
export type ResolvedTransition = Exclude<TransitionType, "auto">;
export type Snap = "off" | "beat" | "bar" | "phrase";
export type Outro = "fade" | "echo" | "cut";

export interface SongInput {
  readonly id: string;
  readonly title: string;
  /** Seconds in the original. */
  readonly start: number;
  readonly end: number;
  /** Semitones, -6 to 6. */
  readonly pitch: number;
  /** Beat grid multiplier override: 0.5, 1 or 2; null = automatic. */
  readonly tempoMult: number | null;
  /** Bar phase override 0 to 3; null = detected. */
  readonly barPhase: number | null;
  readonly keepTempo: boolean;
}

export interface TransitionInput {
  readonly type: TransitionType;
  readonly bars: number;
  readonly riser: boolean;
}

export interface MixSettings {
  readonly tempoMatch: boolean;
  /** null = choose automatically. */
  readonly targetBpm: number | null;
  /** 0.08 = songs may be stretched by up to 8%. */
  readonly maxStretch: number;
  readonly snap: Snap;
  readonly introBars: number;
  readonly outro: Outro;
  readonly outroBars: number;
  /** Target integrated loudness of the master, LUFS. */
  readonly loudness: number;
  /** Each song section is matched to this loudness before mixing, LUFS. */
  readonly songLoudness: number;
}

export interface ProjectInput {
  readonly songs: readonly SongInput[];
  /** One fewer than songs. */
  readonly transitions: readonly TransitionInput[];
  readonly settings: MixSettings;
}

export interface SongPlan {
  readonly index: number;
  readonly id: string;
  readonly title: string;
  readonly duration: number;
  readonly nativeBpm: number;
  readonly mult: number;
  /** Playback speed; 1 = unchanged, >1 = faster. */
  readonly rate: number;
  readonly matched: boolean;
  readonly effectiveBpm: number;
  readonly pitch: number;
  readonly key: string;
  readonly camelot: string;
  readonly barPhase: number;
  readonly startRequested: number;
  readonly endRequested: number;
  /** Section on air after snapping, seconds in the original. */
  readonly start: number;
  readonly end: number;
  /** Audio actually read, including lead-in and tail, seconds in the original. */
  readonly inStart: number;
  readonly inEnd: number;
  /** Output time of inStart. */
  readonly outStart: number;
  /** Output time of start. */
  readonly outOn: number;
  /** Output time of end. */
  readonly outOff: number;
  readonly bars: number;
  readonly warnings: readonly string[];
}

export interface TransitionPlan {
  readonly index: number;
  readonly requested: TransitionType;
  readonly type: ResolvedTransition;
  readonly bars: number;
  readonly riser: boolean;
  readonly beatmatched: boolean;
  /** Output seconds where both songs play (blend, filter: whole overlap; fade: half the fade-in). */
  readonly overlap: number;
  /** Output seconds of echo tail (echo). */
  readonly echoLength: number;
  /** Output seconds the outgoing song fades over, ending at the switch (fade). */
  readonly fadeOut: number;
  /** Output seconds the incoming song fades in over, centred on the switch (fade). */
  readonly fadeIn: number;
  /** Output time of the hand-over. */
  readonly switchAt: number;
  readonly keyOk: boolean;
  readonly keyFrom: string;
  readonly keyTo: string;
  /** Semitone shift for the incoming song that would make the keys fit; null if none within 2. */
  readonly suggestedPitch: number | null;
  readonly tempoFrom: number;
  readonly tempoTo: number;
  readonly warnings: readonly string[];
}

export interface Plan {
  readonly targetBpm: number;
  readonly settings: MixSettings;
  readonly songs: readonly SongPlan[];
  readonly transitions: readonly TransitionPlan[];
  readonly outro: { readonly type: Outro; readonly bars: number; readonly length: number };
  readonly introBars: number;
  readonly duration: number;
}

/** Called with 0 to 1 and a short status line. */
export type Progress = (fraction: number, message: string) => void;

export interface RenderOptions {
  /** Render only this output-time window (previews). Omitted = whole medley. */
  readonly window?: readonly [number, number];
}

export interface RenderResult {
  readonly audio: Stereo;
  /** Output seconds of audio[0]. */
  readonly startsAt: number;
  /** Integrated loudness of the result, LUFS; null for windows shorter than 1 s. */
  readonly lufs: number | null;
  readonly peakDb: number;
}
