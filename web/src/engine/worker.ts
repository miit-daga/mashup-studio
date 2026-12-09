import { type FromWorker, parseToWorker, type ToWorker } from "../boundary/messages";
import { analyze } from "./analysis";
import { stretch } from "./dsp/stretch";
import { encodeMp3 } from "./encode/mp3";
import { encodeWav } from "./encode/wav";
import { makePlan, previewWindow } from "./plan";
import { render } from "./render";
import { encodeAs, renderJob } from "./tools";
import type { Analysis, Progress, ProjectInput, Stereo } from "./types";

/**
 * Runs the audio engine off the main thread. Songs are transferred in once ("load") and kept
 * here, so planning and rendering never copy audio between threads again.
 */

const sources = new Map<string, Stereo>();
const analyses = new Map<string, Analysis>();

function post(message: FromWorker, transfer: Transferable[] = []): void {
  self.postMessage(message, { transfer });
}

const progressFor =
  (requestId: number) =>
  (fraction: number, message: string): void => {
    post({ type: "progress", requestId, fraction, message });
  };

function handleLoad(message: Extract<ToWorker, { type: "load" }>): void {
  const audio: Stereo = {
    left: message.left,
    right: message.right,
    sampleRate: message.sampleRate,
  };
  const analysis = analyze(audio, progressFor(message.requestId));
  sources.set(message.id, audio);
  analyses.set(message.id, analysis);
  post({ type: "loaded", requestId: message.requestId, id: message.id, analysis });
}

/**
 * A practice copy is the finished master slowed down with its pitch kept. WSOLA output is a
 * weighted average of input samples, so the limiter's ceiling still holds.
 */
function atSpeed(audio: Stereo, speed: number, progress: Progress): Stereo {
  if (speed === 1) return audio;
  progress(0.8, "Slowing down for practice");
  return stretch(audio, speed, 0);
}

function handleRender(
  requestId: number,
  project: ProjectInput,
  preview: number | null,
  speed: number,
): void {
  const plan = makePlan(project, analyses);
  const progress = progressFor(requestId);
  const options = preview === null ? {} : { window: previewWindow(plan, preview) };
  const result = render(plan, sources, options, (f, m) => {
    progress(f * 0.8, m);
  });
  const audio = atSpeed(result.audio, speed, progress);
  const wav = encodeWav(audio, preview === null ? 24 : 16);
  const mp3 =
    preview === null
      ? encodeMp3(audio, 320, (f) => {
          progress(0.8 + f * 0.2, "Encoding MP3");
        })
      : null;
  const duration = audio.left.length / audio.sampleRate;
  const transfer = mp3 === null ? [wav.buffer] : [wav.buffer, mp3.buffer];
  post(
    {
      type: "rendered",
      requestId,
      plan,
      wav,
      mp3,
      duration,
      lufs: result.lufs,
      peakDb: result.peakDb,
    },
    transfer,
  );
}

/** Tool pages: a cut or a join of loaded songs, encoded in the requested format. */
function handleExport(message: Extract<ToWorker, { type: "export" }>): void {
  const progress = progressFor(message.requestId);
  progress(0, message.job.kind === "cut" ? "Cutting" : "Joining");
  const audio = renderJob(message.job, sources, analyses);
  const bytes = encodeAs(audio, message.format, progress);
  const duration = audio.left.length / audio.sampleRate;
  const { requestId, format } = message;
  post({ type: "exported", requestId, format, bytes, duration }, [bytes.buffer]);
}

function handle(message: ToWorker): void {
  switch (message.type) {
    case "load":
      handleLoad(message);
      return;
    case "drop":
      sources.delete(message.id);
      analyses.delete(message.id);
      return;
    case "plan":
      post({
        type: "planned",
        requestId: message.requestId,
        plan: makePlan(message.project, analyses),
      });
      return;
    case "render":
      handleRender(message.requestId, message.project, message.preview, message.speed ?? 1);
      return;
    case "export":
      handleExport(message);
      return;
  }
}

// eslint-disable-next-line sonarjs/post-message -- a dedicated worker only receives messages from the page that created it
self.addEventListener("message", (event: MessageEvent<Parameters<typeof parseToWorker>[0]>) => {
  const message = parseToWorker(event.data);
  if (message === null) return;
  try {
    handle(message);
  } catch (error: unknown) {
    const requestId = "requestId" in message ? message.requestId : -1;
    post({
      type: "failed",
      requestId,
      message: error instanceof Error ? error.message : String(error),
    });
  }
});
