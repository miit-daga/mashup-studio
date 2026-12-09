import { afterEach, describe, expect, it, vi } from "vitest";
import { decodeAudio } from "./decode";

const SAMPLE_RATE = 44_100;

/** The browser's OfflineAudioContext, reduced to what decoding uses; records every context made. */
function fakeAudioContext(duration: number, channels: Float32Array[]) {
  const made: { channels: number; length: number; rate: number; started: boolean }[] = [];
  class FakeContext {
    readonly destination = {};
    private readonly record;
    constructor(channelCount: number, length: number, rate: number) {
      this.record = { channels: channelCount, length, rate, started: false };
      made.push(this.record);
    }
    decodeAudioData(): Promise<{ duration: number }> {
      return Promise.resolve({ duration });
    }
    createBufferSource() {
      const record = this.record;
      return {
        buffer: null,
        connect: () => undefined,
        start: () => {
          record.started = true;
        },
      };
    }
    startRendering() {
      return Promise.resolve({
        numberOfChannels: channels.length,
        getChannelData: (i: number) => channels[i] ?? new Float32Array(0),
      });
    }
  }
  vi.stubGlobal("OfflineAudioContext", FakeContext);
  return made;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("decodeAudio", () => {
  it("renders the decoded song at 44.1 kHz for its whole length", async () => {
    const made = fakeAudioContext(2.5, [
      new Float32Array([0.1, 0.2]),
      new Float32Array([0.3, 0.4]),
    ]);
    const audio = await decodeAudio(new ArrayBuffer(8));
    expect(made[1]).toEqual({
      channels: 2,
      length: 2.5 * SAMPLE_RATE,
      rate: SAMPLE_RATE,
      started: true,
    });
    expect(audio.sampleRate).toBe(SAMPLE_RATE);
    expect([...audio.left]).toEqual([...new Float32Array([0.1, 0.2])]);
    expect([...audio.right]).toEqual([...new Float32Array([0.3, 0.4])]);
  });

  it("uses the one channel for both sides when the render comes back mono", async () => {
    fakeAudioContext(1, [new Float32Array([0.5])]);
    const audio = await decodeAudio(new ArrayBuffer(8));
    expect([...audio.right]).toEqual([...audio.left]);
  });

  it("renders at least one sample for an empty file", async () => {
    const made = fakeAudioContext(0, [new Float32Array(1), new Float32Array(1)]);
    await decodeAudio(new ArrayBuffer(8));
    expect(made[1]?.length).toBe(1);
  });

  it("returns copies, not views of the context's buffers", async () => {
    const left = new Float32Array([0.25]);
    fakeAudioContext(1, [left, new Float32Array([0])]);
    const audio = await decodeAudio(new ArrayBuffer(8));
    left[0] = 1;
    expect(audio.left[0]).toBe(0.25);
  });
});
