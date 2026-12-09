import * as z from "zod/mini";

/**
 * Messages between the page and the engine worker. The worker parses everything it receives
 * with these schemas, so the engine only ever sees typed data.
 */

const songInput = z.object({
  id: z.string(),
  title: z.string(),
  start: z.number().check(z.nonnegative()),
  end: z.number().check(z.nonnegative()),
  pitch: z.int().check(z.minimum(-6), z.maximum(6)),
  tempoMult: z.nullable(
    z
      .number()
      .check(
        z.refine(
          (value) => [0.5, 1, 2].includes(value),
          "Tempo reading must be half, as detected or double.",
        ),
      ),
  ),
  barPhase: z.nullable(z.int().check(z.minimum(0), z.maximum(3))),
  keepTempo: z.boolean(),
});

const transitionInput = z.object({
  type: z.enum(["auto", "fade", "blend", "filter", "echo", "cut"]),
  bars: z.int().check(z.minimum(1), z.maximum(32)),
  riser: z.boolean(),
});

const mixSettings = z.object({
  tempoMatch: z.boolean(),
  targetBpm: z.nullable(z.number().check(z.minimum(40), z.maximum(240))),
  maxStretch: z.number().check(z.minimum(0), z.maximum(0.25)),
  snap: z.enum(["off", "beat", "bar", "phrase"]),
  introBars: z.int().check(z.minimum(0), z.maximum(16)),
  outro: z.enum(["fade", "echo", "cut"]),
  outroBars: z.int().check(z.minimum(0), z.maximum(16)),
  loudness: z.number().check(z.minimum(-30), z.maximum(-6)),
  songLoudness: z.number().check(z.minimum(-30), z.maximum(-6)),
});

export const projectSchema = z.object({
  songs: z.readonly(z.array(songInput)),
  transitions: z.readonly(z.array(transitionInput)),
  settings: mixSettings,
});

const float32 = z.custom<Float32Array>((value) => value instanceof Float32Array);
const bytes = z.custom<Uint8Array>((value) => value instanceof Uint8Array);

// Tool pages: cut one loaded song, or join loaded songs whole with crossfades.
const seconds = z.number().check(z.minimum(0), z.maximum(30));
const exportJob = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("cut"),
    id: z.string(),
    start: z.number().check(z.nonnegative()),
    end: z.number().check(z.nonnegative()),
    fadeIn: seconds,
    fadeOut: seconds,
  }),
  z.object({
    kind: z.literal("join"),
    ids: z.readonly(z.array(z.string()).check(z.minLength(2))),
    crossfade: seconds,
    matchLoudness: z.boolean(),
  }),
]);
const exportFormat = z.enum(["mp3", "wav", "preview"]);
const exportRequest = z.object({
  type: z.literal("export"),
  requestId: z.number(),
  job: exportJob,
  format: exportFormat,
});
const exportReply = z.object({
  type: z.literal("exported"),
  requestId: z.number(),
  format: exportFormat,
  bytes,
  duration: z.number(),
});

export const toWorker = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("load"),
    requestId: z.number(),
    id: z.string(),
    left: float32,
    right: float32,
    sampleRate: z.number().check(z.positive()),
  }),
  z.object({ type: z.literal("drop"), id: z.string() }),
  z.object({ type: z.literal("plan"), requestId: z.number(), project: projectSchema }),
  z.object({
    type: z.literal("render"),
    requestId: z.number(),
    project: projectSchema,
    preview: z.nullable(z.int().check(z.nonnegative())),
    /** Practice copy: the finished master slowed to this speed, pitch kept. Omitted = 1. */
    speed: z.optional(z.number().check(z.minimum(0.5), z.maximum(1))),
  }),
  exportRequest,
]);
export type ToWorker = z.infer<typeof toWorker>;

const keyEstimate = z.object({
  tonic: z.number(),
  mode: z.enum(["major", "minor"]),
  name: z.string(),
  camelot: z.string(),
  confidence: z.number(),
});

export const analysisSchema = z.object({
  duration: z.number(),
  bpm: z.number(),
  beats: z.readonly(z.array(z.number())),
  downbeatPhase: z.number(),
  beatMethod: z.enum(["grid", "tracked", "none"]),
  beatQuality: z.number(),
  key: keyEstimate,
  lufs: z.number(),
  peaks: z.readonly(z.array(z.number())),
  peaksPerSecond: z.number(),
  highlight: z.nullable(z.object({ start: z.number(), end: z.number() })),
});

const songPlan = z.object({
  index: z.number(),
  id: z.string(),
  title: z.string(),
  duration: z.number(),
  nativeBpm: z.number(),
  mult: z.number(),
  rate: z.number(),
  matched: z.boolean(),
  effectiveBpm: z.number(),
  pitch: z.number(),
  key: z.string(),
  camelot: z.string(),
  barPhase: z.number(),
  startRequested: z.number(),
  endRequested: z.number(),
  start: z.number(),
  end: z.number(),
  inStart: z.number(),
  inEnd: z.number(),
  outStart: z.number(),
  outOn: z.number(),
  outOff: z.number(),
  bars: z.number(),
  warnings: z.readonly(z.array(z.string())),
});

const transitionPlan = z.object({
  index: z.number(),
  requested: transitionInput.shape.type,
  type: z.enum(["fade", "blend", "filter", "echo", "cut"]),
  bars: z.number(),
  riser: z.boolean(),
  beatmatched: z.boolean(),
  overlap: z.number(),
  echoLength: z.number(),
  fadeOut: z.number(),
  fadeIn: z.number(),
  switchAt: z.number(),
  keyOk: z.boolean(),
  keyFrom: z.string(),
  keyTo: z.string(),
  suggestedPitch: z.nullable(z.number()),
  tempoFrom: z.number(),
  tempoTo: z.number(),
  warnings: z.readonly(z.array(z.string())),
});

export const planSchema = z.object({
  targetBpm: z.number(),
  settings: mixSettings,
  songs: z.readonly(z.array(songPlan)),
  transitions: z.readonly(z.array(transitionPlan)),
  outro: z.object({ type: mixSettings.shape.outro, bars: z.number(), length: z.number() }),
  introBars: z.number(),
  duration: z.number(),
});

export const fromWorker = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("progress"),
    requestId: z.number(),
    fraction: z.number(),
    message: z.string(),
  }),
  z.object({
    type: z.literal("loaded"),
    requestId: z.number(),
    id: z.string(),
    analysis: analysisSchema,
  }),
  z.object({ type: z.literal("planned"), requestId: z.number(), plan: planSchema }),
  z.object({
    type: z.literal("rendered"),
    requestId: z.number(),
    plan: planSchema,
    wav: bytes,
    mp3: z.nullable(bytes),
    duration: z.number(),
    lufs: z.nullable(z.number()),
    peakDb: z.number(),
  }),
  z.object({ type: z.literal("failed"), requestId: z.number(), message: z.string() }),
  exportReply,
]);
export type FromWorker = z.infer<typeof fromWorker>;

/** Parse a message arriving in the worker; null for anything that isn't one of ours. */
export function parseToWorker(data: unknown): ToWorker | null {
  const parsed = toWorker.safeParse(data);
  return parsed.success ? parsed.data : null;
}

/** Parse a message arriving from the worker; null for anything that isn't one of ours. */
export function parseFromWorker(data: unknown): FromWorker | null {
  const parsed = fromWorker.safeParse(data);
  return parsed.success ? parsed.data : null;
}
