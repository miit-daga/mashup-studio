import { limiter } from "../dsp/limiter";
import { integratedLoudness } from "../dsp/loudness";
import { mapChannels, SAMPLE_RATE } from "../dsp/stereo";
import type { Stereo } from "../types";
import { ms } from "./track";

const CEILING_DB = -1;
/** Corrective passes may add at most this much on top of the first gain. */
const MAX_BOOST_DB = 4;

const scaled = (audio: Stereo, db: number): Stereo => {
  const g = 10 ** (db / 20);
  return mapChannels(audio, (ch) => ch.map((v) => v * g));
};

const limited = (mix: Stereo, db: number): Stereo =>
  limiter(scaled(mix, db), { ceilingDb: CEILING_DB });

/**
 * Full render: gain to the target loudness, brickwall at -1 dBFS, then up to two corrective
 * passes because the limiter shaves some loudness off.
 */
function masterFull(mix: Stereo, target: number): Stereo {
  const measured = integratedLoudness(mix);
  let gainDb = Number.isFinite(measured) ? target - measured : 0;
  let out = limited(mix, gainDb);
  let boost = 0;
  for (let pass = 0; pass < 2; pass++) {
    const lufs = integratedLoudness(out);
    if (!Number.isFinite(lufs) || target - lufs < 0.3 || boost >= MAX_BOOST_DB) break;
    const step = Math.min(MAX_BOOST_DB - boost, target - lufs);
    boost += step;
    gainDb += step;
    out = limited(mix, gainDb);
  }
  return out;
}

/** Linear 40 ms fade at both ends, so a preview never starts or stops with a click. */
function edgeFades(audio: Stereo): Stereo {
  const n = audio.left.length;
  const e = Math.min(ms(40), Math.floor(n / 4));
  return mapChannels(audio, (ch) =>
    ch.map((v, i) => {
      const edge = Math.min(i, n - 1 - i);
      return edge < e ? (v * edge) / Math.max(1, e - 1) : v;
    }),
  );
}

export interface MasterOptions {
  readonly loudness: number;
  readonly songLoudness: number;
  /** Previews use a fixed gain (songs are already at songLoudness) and get edge fades. */
  readonly windowed: boolean;
}

export function master(mix: Stereo, options: MasterOptions): Stereo {
  if (!options.windowed && mix.left.length > SAMPLE_RATE) return masterFull(mix, options.loudness);
  const out = limited(mix, options.loudness - options.songLoudness);
  return options.windowed ? edgeFades(out) : out;
}
