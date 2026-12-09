import type { Engine } from "@/boundary/engine-client";
import type { Notice } from "@/components/glass/toast";
import type { ProjectInput } from "@/engine/types";
import type { Studio } from "@/lib/studio/studio";

/** What the studio's parts (playback, output, order, share) need from the controller. */
export interface StudioHost {
  readonly studio: Studio;
  readonly engine: Engine;
  /** Tells the views something changed outside `Studio` (playback, a question, a busy flag). */
  readonly emit: () => void;
  /** Stops every player, before anything that changes what they would play. */
  readonly stopAll: () => void;
  /** The engine input, or null while a song is missing something. */
  readonly project: () => ProjectInput | null;
  /** Identifies the current songs, times and settings; a render made for another key is stale. */
  readonly projectKey: () => string;
  readonly toast: (notice: Notice) => void;
}

/** Plays `audio`, letting go quietly when the browser refuses (no gesture, no source). */
export function playQuietly(audio: HTMLAudioElement, refused: () => void = () => undefined): void {
  audio.play().catch(refused);
}
