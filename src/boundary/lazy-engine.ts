import type { ExportFormat, ExportJob } from "../engine/tools";
import type { Analysis, Plan, ProjectInput, Stereo } from "../engine/types";
import type { Engine, EngineClient, Exported, Rendered } from "./engine-client";

type Progress = (fraction: number, message: string) => void;

/** Every call the pages make: the studio's and the tool pages' export. */
export type EngineCalls = Engine & Pick<EngineClient, "exportAudio">;

/** Loads the engine client and starts its worker; tests pass a stand-in. */
export type StartEngine = () => Promise<EngineCalls>;

/** The real start: the client, its message schemas and the worker load on first use. */
const startWorkerClient: StartEngine = async () => {
  const [{ EngineClient }, { startEngineWorker }] = await Promise.all([
    import("./engine-client"),
    import("./engine-worker"),
  ]);
  return new EngineClient(startEngineWorker());
};

/**
 * The audio engine as pages use it: the same calls as `EngineClient`, but the client (with
 * its zod message schemas) and the worker load on the first call, so a page that never
 * analyzes anything carries none of it. Every call waits for the one shared client.
 */
export class LazyEngine implements Engine {
  private client: Promise<EngineCalls> | null = null;

  constructor(private readonly start: StartEngine = startWorkerClient) {}

  private started(): Promise<EngineCalls> {
    this.client ??= this.start();
    return this.client;
  }

  async load(id: string, audio: Stereo, progress?: Progress): Promise<Analysis> {
    return (await this.started()).load(id, audio, progress);
  }

  /** Nothing to drop before the first load: the worker holds no songs yet. */
  drop(id: string): void {
    void this.client?.then((client) => {
      client.drop(id);
    });
  }

  async plan(project: ProjectInput): Promise<Plan> {
    return (await this.started()).plan(project);
  }

  async render(
    project: ProjectInput,
    preview: number | null,
    progress?: Progress,
    speed?: number,
  ): Promise<Rendered> {
    return (await this.started()).render(project, preview, progress, speed);
  }

  async exportAudio(job: ExportJob, format: ExportFormat, progress?: Progress): Promise<Exported> {
    return (await this.started()).exportAudio(job, format, progress);
  }
}
