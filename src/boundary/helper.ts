import * as z from "zod/mini";
import { getBytes, getJson } from "./http";
import { pollUntil } from "./poll";

/** Client for the local helper (`mashup-helper`) that downloads YouTube audio on this computer. */

export const HELPER_URL = "http://127.0.0.1:8765";

const health = z.object({ name: z.literal("mashup-helper"), version: z.string() });

const job = z.object({
  id: z.string(),
  video: z.string(),
  status: z.enum(["running", "done", "error"]),
  error: z.nullable(z.string()),
  title: z.nullable(z.string()),
  duration: z.nullable(z.number()),
});

export interface FetchedSong {
  readonly video: string;
  readonly title: string;
  readonly bytes: ArrayBuffer;
}

/** True when the helper answers on this computer. */
export async function helperAvailable(): Promise<boolean> {
  try {
    await getJson(`${HELPER_URL}/health`, health, { timeoutMs: 1500 });
    return true;
  } catch {
    return false;
  }
}

/** Ask the helper to download `url`, wait for it, then fetch the WAV it produced. */
export async function fetchFromYouTube(
  url: string,
  onStatus: (message: string) => void,
): Promise<FetchedSong> {
  const started = await getJson(`${HELPER_URL}/fetch`, job, {
    method: "POST",
    body: JSON.stringify({ url }),
  });
  onStatus("Downloading from YouTube");
  const finished = await pollUntil(
    async () => {
      const current = await getJson(`${HELPER_URL}/jobs/${started.id}`, job);
      return current.status === "running" ? undefined : current;
    },
    { intervalMs: 700, timeoutMs: 10 * 60_000 },
  );
  if (finished.status === "error") throw new Error(finished.error ?? "Download failed.");
  onStatus("Loading audio");
  const bytes = await getBytes(`${HELPER_URL}/audio/${finished.video}`, { timeoutMs: 120_000 });
  return { video: finished.video, title: finished.title ?? finished.video, bytes };
}
