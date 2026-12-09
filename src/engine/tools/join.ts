import { fadeIn, fadeOut } from "../dsp/gain";
import { limiter } from "../dsp/limiter";
import { addInto, mapChannels, silence } from "../dsp/stereo";
import type { Stereo } from "../types";

/** One whole song in a join and the gain it gets, dB. */
export interface JoinPart {
  readonly audio: Stereo;
  readonly gainDb: number;
}

/** Loudness matching never moves a song by more than this, dB. */
const MAX_MATCH_DB = 12;
/** Songs at or below the BS.1770 absolute gate have no loudness to match. */
const SILENT_LUFS = -70;

/**
 * Overlap in samples between each pair of neighbours, for a crossfade of `crossfade` samples.
 * A crossfade takes at most half of the
 * shorter song, so a short song in the middle still has room for both of its fades.
 */
export function overlaps(lengths: readonly number[], crossfade: number): number[] {
  return lengths.slice(1).map((length, i) => {
    const shorter = Math.min(length, lengths[i] ?? 0);
    return Math.max(0, Math.min(Math.round(crossfade), Math.floor(shorter / 2)));
  });
}

/** Length of the joined audio, samples; `crossfade` is in samples too. */
export function joinedLength(lengths: readonly number[], crossfade: number): number {
  const total = lengths.reduce((sum, length) => sum + length, 0);
  return total - overlaps(lengths, crossfade).reduce((sum, o) => sum + o, 0);
}

/** Gain per song, dB, that brings each one to the median loudness of the set. */
export function matchGains(lufs: readonly number[]): number[] {
  const measured = lufs.filter((value) => value > SILENT_LUFS).toSorted((a, b) => a - b);
  if (measured.length === 0) return lufs.map(() => 0);
  // The median: the middle value, or the mean of the two middle values.
  const upper = measured[Math.floor(measured.length / 2)] ?? 0;
  const lower = measured[Math.ceil(measured.length / 2) - 1] ?? 0;
  const target = (upper + lower) / 2;
  return lufs.map((value) =>
    value > SILENT_LUFS ? Math.max(-MAX_MATCH_DB, Math.min(MAX_MATCH_DB, target - value)) : 0,
  );
}

/**
 * Whole songs one after another, each pair joined by an equal-power crossfade of `crossfade`
 * seconds. Peaks are held below -1 dBFS, because overlapping songs can add up past full scale.
 */
export function joinAudio(parts: readonly JoinPart[], crossfade: number): Stereo {
  const rate = parts[0]?.audio.sampleRate ?? 44_100;
  if (parts.some((part) => part.audio.sampleRate !== rate)) {
    throw new Error("All songs must have the same sample rate.");
  }
  const lengths = parts.map((part) => part.audio.left.length);
  const fades = overlaps(lengths, crossfade * rate);
  const out = silence(joinedLength(lengths, crossfade * rate), rate);
  let at = 0;
  parts.forEach((part, i) => {
    const n = part.audio.left.length;
    const gain = new Float32Array(n).fill(10 ** (part.gainDb / 20));
    const before = i === 0 ? 0 : (fades[i - 1] ?? 0);
    const after = fades[i] ?? 0;
    if (before > 0) fadeIn(gain, 0, before);
    if (after > 0) fadeOut(gain, n - after, n);
    addInto(
      out,
      at,
      mapChannels(part.audio, (channel) => channel.map((v, j) => v * (gain[j] ?? 0))),
    );
    at += n - after;
  });
  return limiter(out, { ceilingDb: -1 });
}
