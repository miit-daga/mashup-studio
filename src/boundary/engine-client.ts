import type { ExportFormat, ExportJob } from "../engine/tools";
import type { Analysis, Plan, ProjectInput, Stereo } from "../engine/types";
import { type FromWorker, parseFromWorker, type ToWorker } from "./messages";

/** Talks to the engine worker: one promise per request, progress through callbacks. */

type Progress = (fraction: number, message: string) => void;

export interface Rendered {
  readonly plan: Plan;
  readonly wav: Uint8Array;
  readonly mp3: Uint8Array | null;
  readonly duration: number;
  readonly lufs: number | null;
  readonly peakDb: number;
}

/** A cut or a join from the tool pages, encoded. */
export interface Exported {
  readonly bytes: Uint8Array;
  readonly duration: number;
}

/** What the studio needs from the audio engine; `EngineClient` runs it in a worker. */
export interface Engine {
  load: (id: string, audio: Stereo, progress?: Progress) => Promise<Analysis>;
  drop: (id: string) => void;
  plan: (project: ProjectInput) => Promise<Plan>;
  render: (
    project: ProjectInput,
    preview: number | null,
    progress?: Progress,
    speed?: number,
  ) => Promise<Rendered>;
}

/**
 * The part of a `Worker` the client uses. The page passes the real worker from
 * `startEngineWorker`; tests pass a stand-in.
 */
export interface EngineWorker {
  postMessage: (message: ToWorker, options?: StructuredSerializeOptions) => void;
  addEventListener: (
    type: "message",
    listener: (event: MessageEvent<Parameters<typeof parseFromWorker>[0]>) => void,
  ) => void;
}

interface Pending {
  readonly resolve: (message: FromWorker) => void;
  readonly reject: (error: Error) => void;
  readonly progress: Progress | undefined;
}

export class EngineClient implements Engine {
  private readonly pending = new Map<number, Pending>();
  private nextId = 1;

  constructor(private readonly worker: EngineWorker) {
    this.worker.addEventListener(
      "message",
      (event: MessageEvent<Parameters<typeof parseFromWorker>[0]>) => {
        this.receive(parseFromWorker(event.data));
      },
    );
  }

  private receive(message: FromWorker | null): void {
    if (message === null) return;
    const waiting = this.pending.get(message.requestId);
    if (waiting === undefined) return;
    if (message.type === "progress") {
      waiting.progress?.(message.fraction, message.message);
      return;
    }
    this.pending.delete(message.requestId);
    if (message.type === "failed") waiting.reject(new Error(message.message));
    else waiting.resolve(message);
  }

  private request(
    build: (requestId: number) => ToWorker,
    progress?: Progress,
    transfer: Transferable[] = [],
  ): Promise<FromWorker> {
    const requestId = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(requestId, { resolve, reject, progress });
      this.worker.postMessage(build(requestId), { transfer });
    });
  }

  /** Hand a decoded song to the worker (the buffers move, they are not copied) and analyze it. */
  async load(id: string, audio: Stereo, progress?: Progress): Promise<Analysis> {
    const reply = await this.request(
      (requestId) => ({
        type: "load",
        requestId,
        id,
        left: audio.left,
        right: audio.right,
        sampleRate: audio.sampleRate,
      }),
      progress,
      [audio.left.buffer, audio.right.buffer],
    );
    if (reply.type !== "loaded") throw new Error("Unexpected reply from the audio engine.");
    return reply.analysis;
  }

  drop(id: string): void {
    this.worker.postMessage({ type: "drop", id } satisfies ToWorker);
  }

  async plan(project: ProjectInput): Promise<Plan> {
    const reply = await this.request((requestId) => ({ type: "plan", requestId, project }));
    if (reply.type !== "planned") throw new Error("Unexpected reply from the audio engine.");
    return reply.plan;
  }

  /**
   * Render the whole medley (preview = null) or the window around one transition. A speed
   * below 1 makes a slowed practice copy of the whole medley.
   */
  async render(
    project: ProjectInput,
    preview: number | null,
    progress?: Progress,
    speed = 1,
  ): Promise<Rendered> {
    const reply = await this.request(
      (requestId) => ({
        type: "render",
        requestId,
        project,
        preview,
        ...(speed === 1 ? {} : { speed }),
      }),
      progress,
    );
    if (reply.type !== "rendered") throw new Error("Unexpected reply from the audio engine.");
    return reply;
  }

  /** Tool pages: cut one loaded song or join loaded songs, then encode the result. */
  async exportAudio(job: ExportJob, format: ExportFormat, progress?: Progress): Promise<Exported> {
    const reply = await this.request(
      (requestId) => ({ type: "export", requestId, job, format }),
      progress,
    );
    if (reply.type !== "exported") throw new Error("Unexpected reply from the audio engine.");
    return { bytes: reply.bytes, duration: reply.duration };
  }
}
