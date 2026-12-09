"use client";

import { useEffect, useRef, useState } from "react";

const NOT_STARTED = "Your browser did not start playback. Press play again.";

/**
 * The cutter's one audio element: listening from a point of the original, and the rendered
 * preview of the cut. The preview is kept until the cut changes, then let go.
 */
export function useCutPlayer(onError: (message: string) => void) {
  const audio = useRef<HTMLAudioElement>(null);
  const preview = useRef<string | null>(null);
  const [playing, setPlaying] = useState(false);

  const play = (src: string, from = 0): void => {
    const node = audio.current;
    if (node === null) return;
    node.src = src;
    node.currentTime = from;
    node.play().catch(() => {
      onError(NOT_STARTED);
    });
  };

  const pause = (): void => {
    audio.current?.pause();
  };

  /** Stops playback and releases the preview; the next Play the cut renders a fresh one. */
  const forget = (): void => {
    pause();
    if (preview.current !== null) URL.revokeObjectURL(preview.current);
    preview.current = null;
  };

  /** Plays the preview, rendering it first when there is none. */
  const playPreview = async (render: () => Promise<Uint8Array | null>): Promise<void> => {
    if (preview.current === null) {
      const bytes = await render();
      if (bytes === null) return;
      preview.current = URL.createObjectURL(
        new Blob([new Uint8Array(bytes)], { type: "audio/wav" }),
      );
    }
    play(preview.current);
  };

  useEffect(
    () => () => {
      if (preview.current !== null) URL.revokeObjectURL(preview.current);
    },
    [],
  );

  const events = {
    onPlay: () => {
      setPlaying(true);
    },
    onPause: () => {
      setPlaying(false);
    },
    onEnded: () => {
      setPlaying(false);
    },
  };

  return {
    audioRef: audio,
    events,
    playing,
    play,
    pause,
    forget,
    playPreview,
    hasPreview: () => preview.current !== null,
  };
}
