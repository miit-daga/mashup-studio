"use client";

import { type RefObject, useEffect, useRef, useState } from "react";
import { reportError } from "@/boundary/log";
import { Surface } from "@/components/glass/surface";
import { formatTime } from "@/lib/time";
import { GlassPlayButton } from "./glass-play-button";
import type { Medley } from "./medley-data";
import { MixMap, MixTable } from "./mix-map";
import { useScrub } from "./scrub";
import type { Caption } from "./stage-math";
import { type RunningStage, runStage, type StageNodes, warmWhenNear } from "./stage-runner";

const NBSP = String.fromCharCode(160);

/** The first song's caption, shown before the data arrives and if it never does. */
const FIRST: Caption = {
  key: "s0",
  bars: 1,
  title: "Funkorama",
  body: `Plays 0:09 to 0:47 of the original at 101${NBSP}BPM.`,
};

const PLAYER_TEXT = {
  paused: ["Play the example", "Play the example medley"],
  loading: ["Loading…", "Loading the example medley"],
  playing: ["Pause", "Pause the example medley"],
} as const;

type PlayerState = keyof typeof PLAYER_TEXT;

/** The example's length in seconds, shown before its data arrives. */
const TOTAL = 131.81;

function playerState(paused: boolean, loading: boolean): PlayerState {
  if (paused) return "paused";
  return loading ? "loading" : "playing";
}

function find<T extends Element>(
  root: ParentNode,
  name: string,
  type: abstract new (...args: never[]) => T,
): T {
  const node = root.querySelector(`[data-stage="${name}"]`);
  if (!(node instanceof type)) throw new Error(`The stage has no ${name}.`);
  return node;
}

function stageNodes(section: HTMLElement): StageNodes {
  return {
    section,
    map: find(section, "map", HTMLElement),
    played: find(section, "played", SVGRectElement),
    playhead: find(section, "playhead", HTMLElement),
    rider: find(section, "rider", HTMLElement),
    clock: find(section, "clock", HTMLElement),
    audio: find(section, "audio", HTMLAudioElement),
  };
}

/** Loads the sample medley, then runs the frame loop over the stage's elements. */
function useStage(sectionRef: RefObject<HTMLElement | null>) {
  const [data, setData] = useState<Medley | null>(null);
  const [caption, setCaption] = useState<Caption>(FIRST);
  const resumeRef = useRef<() => number>(() => 0);
  const stageRef = useRef<RunningStage | null>(null);

  useEffect(() => {
    let live = true;
    // The data's schema (zod) loads with the data, not with the page.
    import("./medley-data")
      .then(({ loadMedley }) => loadMedley("/data/medley.json"))
      .then((loaded) => {
        if (live) setData(loaded);
      })
      .catch((error: unknown) => {
        // The caption already describes the first song, so the page still reads without the data.
        reportError("loading the sample medley", error);
      });
    return () => {
      live = false;
    };
  }, []);

  useEffect(() => {
    const section = sectionRef.current;
    if (section === null) return undefined;
    return warmWhenNear(section, find(section, "audio", HTMLAudioElement));
  }, [sectionRef]);

  useEffect(() => {
    const section = sectionRef.current;
    if (data === null || section === null) return undefined;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const stage = runStage(stageNodes(section), data, { onCaption: setCaption, reduced });
    resumeRef.current = stage.resumeAt;
    stageRef.current = stage;
    return () => {
      stageRef.current = null;
      stage.stop();
    };
  }, [data, sectionRef]);

  const scrub = useScrub(stageRef);
  return { data, caption, resumeRef, scrub };
}

/** Play, Loading… and Pause. On a slow connection "play" fires long before any sound. */
function usePlayer(sectionRef: RefObject<HTMLElement | null>, resumeRef: RefObject<() => number>) {
  const [paused, setPaused] = useState(true);
  const [loading, setLoading] = useState(false);
  const state = playerState(paused, loading);

  const toggle = (): void => {
    const section = sectionRef.current;
    if (section === null) return;
    const audio = find(section, "audio", HTMLAudioElement);
    if (!audio.paused) {
      audio.pause();
      return;
    }
    setLoading(true);
    const from = resumeRef.current();
    if (from > 0) audio.currentTime = from;
    audio.play().catch(() => {
      audio.pause();
      setLoading(false);
    });
  };

  const sync = (event: { readonly currentTarget: HTMLAudioElement }): void => {
    setPaused(event.currentTarget.paused);
  };
  const events = {
    onPlay: sync,
    onPause: sync,
    onEnded: sync,
    onWaiting: () => {
      setLoading(true);
    },
    onPlaying: () => {
      setLoading(false);
    },
  };
  return { state, toggle, events };
}

function StepBars({ lit }: { readonly lit: number }) {
  return (
    <ol aria-hidden="true" className="flex gap-1">
      {[0, 1, 2, 3].map((bar) => (
        <li
          key={bar}
          data-on={bar < lit}
          className="h-1 w-8 rounded-pill bg-surface-2 data-[on=true]:bg-accent"
        />
      ))}
    </ol>
  );
}

/**
 * The landing page's one scroll moment: a medley made in the studio. The panel stays pinned
 * while the visitor scrolls through a tall section, and the playhead follows the scroll, slowing
 * down around each change of song; Play hands the playhead to the music.
 */
export function ExampleStage() {
  const sectionRef = useRef<HTMLElement>(null);
  const { data, caption, resumeRef, scrub } = useStage(sectionRef);
  const player = usePlayer(sectionRef, resumeRef);
  const [label, name] = PLAYER_TEXT[player.state];
  return (
    <section
      ref={sectionRef}
      id="mix"
      aria-labelledby="mix-title"
      className="relative h-[300svh] max-sm:h-[260svh]"
    >
      <div className="sticky top-0 flex h-svh flex-col justify-center px-6 pt-24 pb-4 max-sm:px-4 max-sm:pt-20">
        <Surface className="mx-auto flex max-h-full min-h-0 w-full max-w-site flex-col gap-6 p-8 max-sm:gap-4 max-sm:p-4">
          <div className="flex items-end justify-between gap-6 max-sm:flex-col max-sm:items-start max-sm:gap-3">
            <div className="flex min-w-0 flex-col gap-2">
              <h2 id="mix-title" className="text-heading-2">
                An example medley
              </h2>
              <p className="text-body-3 text-muted max-sm:text-body-6">
                Four tracks mixed in the studio with the default crossfades. Play it, scroll, or
                drag across the mix to follow it.
              </p>
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-4">
              <GlassPlayButton
                aria-label={name}
                aria-busy={player.state === "loading"}
                onClick={player.toggle}
              >
                {label}
              </GlassPlayButton>
              <p className="readout" aria-hidden="true">
                Mix <span data-stage="clock">0:00</span> /{" "}
                <span>{formatTime(data?.duration ?? TOTAL, 0)}</span>
              </p>
            </div>
          </div>
          <MixMap data={data} scrub={scrub} />
          <div className="flex min-h-14 items-end justify-between gap-6 max-sm:flex-col max-sm:items-start max-sm:gap-3">
            <div aria-live="polite" className="max-w-measure">
              <p className="text-title-2">{caption.title}</p>
              <p className="text-body-6 text-muted">{caption.body}</p>
            </div>
            <StepBars lit={caption.bars} />
          </div>
          <MixTable data={data} />
        </Surface>
      </div>
      {/* No captions: instrumental music, and the credits name every track. */}
      <audio data-stage="audio" src="/audio/example.mp3" preload="metadata" {...player.events} />
    </section>
  );
}
