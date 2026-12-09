import type { Stereo } from "../engine/types";

/** Decode any audio file the browser understands into 44.1 kHz stereo. */
export const SAMPLE_RATE = 44_100;

export async function decodeAudio(bytes: ArrayBuffer): Promise<Stereo> {
  const probe = new OfflineAudioContext(2, 1, SAMPLE_RATE);
  const decoded = await probe.decodeAudioData(bytes);
  // Rendering through an offline context resamples to SAMPLE_RATE and up-mixes mono to stereo.
  const length = Math.max(1, Math.ceil(decoded.duration * SAMPLE_RATE));
  const context = new OfflineAudioContext(2, length, SAMPLE_RATE);
  const source = context.createBufferSource();
  source.buffer = decoded;
  source.connect(context.destination);
  source.start();
  const rendered = await context.startRendering();
  return {
    left: rendered.getChannelData(0).slice(),
    right: rendered.getChannelData(rendered.numberOfChannels > 1 ? 1 : 0).slice(),
    sampleRate: SAMPLE_RATE,
  };
}
