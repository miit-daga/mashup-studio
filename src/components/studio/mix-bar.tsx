"use client";

import { useEffect, useRef } from "react";
import { Button } from "@/components/glass/button";
import { ButtonLink } from "@/components/glass/button-link";
import { Surface } from "@/components/glass/surface";
import { formatTime } from "@/lib/studio/model";
import { ICON_BUTTON, Icon, PLAY_MIX_ID } from "./look";
import { MixOverview } from "./mix-overview";
import { PracticeControls } from "./practice-controls";
import { selectMix } from "./selectors";
import { useController, useStudio } from "./use-studio";

/**
 * The mix bar: overview, play/pause, time, state, practice speed, downloads and Render mix.
 * Fixed to the bottom on wide screens; on narrow ones it wraps and sits at the end of the page.
 */

type Mix = ReturnType<typeof selectMix>;

/** What the state line says next to the clock. */
function stateText(mix: Mix): string {
  if (mix.rendering !== null) {
    return `${mix.rendering.message}… ${String(Math.round(mix.rendering.fraction * 100))}%`;
  }
  if (mix.renderError !== null) return mix.renderError;
  if (mix.output !== null && !mix.current) return "Changed since the last render";
  if (mix.output === null && mix.plan !== null) return "Not rendered yet";
  return "";
}

/** The same news for a screen reader, without the progress steps. */
function announcement(mix: Mix): string {
  if (mix.rendering !== null) return "Rendering the mix.";
  if (mix.renderError !== null) return mix.renderError;
  if (mix.output !== null && mix.current) return "The mix is rendered and ready to play.";
  return "";
}

function stateTone(mix: Mix): string {
  if (mix.renderError !== null) return "text-danger";
  if (mix.output !== null && !mix.current) return "text-fg";
  return "text-muted";
}

/** "0:42 / 3:10", written every frame straight into the page. */
function MixClock({ total, current }: { readonly total: number; readonly current: boolean }) {
  const controller = useController();
  const clock = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    let frame = 0;
    let shown = "";
    const tick = (): void => {
      const seconds = current ? controller.output.mixAudio.currentTime : 0;
      const text = total > 0 ? `${formatTime(seconds, 0)} / ${formatTime(total, 0)}` : "0:00";
      if (text !== shown && clock.current !== null) clock.current.textContent = text;
      shown = text;
      frame = requestAnimationFrame(tick);
    };
    tick();
    return () => {
      cancelAnimationFrame(frame);
    };
  }, [controller, total, current]);
  return <span ref={clock} className="readout min-w-22 text-studio-muted" data-mix-time />;
}

function Downloads({ mix }: { readonly mix: Mix }) {
  if (!mix.current || mix.output === null) return null;
  const { mp3Url, wavUrl } = mix.output;
  return (
    <>
      {mp3Url === null ? null : (
        <ButtonLink href={mp3Url} download="medley.mp3" size="sm" className="pointer-coarse:h-12">
          Download MP3
        </ButtonLink>
      )}
      <ButtonLink href={wavUrl} download="medley.wav" size="sm" className="pointer-coarse:h-12">
        Download WAV
      </ButtonLink>
    </>
  );
}

export function MixBar() {
  const controller = useController();
  const mix = useStudio(selectMix);
  const total = mix.output?.duration ?? mix.plan?.duration ?? 0;
  const state = stateText(mix);
  return (
    <footer
      aria-label="Mix"
      className="z-40 px-3 pb-3 min-[961px]:fixed min-[961px]:inset-x-0 min-[961px]:bottom-0"
    >
      <Surface className="mx-auto max-w-[1280px] rounded-2xl">
        <div className="flex flex-col gap-3 p-3 sm:px-5">
          <MixOverview
            plan={mix.plan}
            empty={mix.planProblem ?? "Add songs to see the mix"}
            current={mix.current}
            duration={mix.output?.duration ?? 0}
          />
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2 min-[961px]:flex-nowrap">
            <Button
              id={PLAY_MIX_ID}
              size="sm"
              className={ICON_BUTTON}
              aria-label={mix.playing ? "Pause mix" : "Play mix"}
              disabled={!mix.current}
              onClick={() => {
                controller.output.togglePlay();
              }}
            >
              <Icon name={mix.playing ? "pause" : "play"} />
            </Button>
            <MixClock total={total} current={mix.current} />
            <span
              className={`min-w-0 basis-full truncate text-body-6 sm:basis-auto ${stateTone(mix)}`}
              data-mix-state
            >
              {state}
            </span>
            <p role="status" className="sr-only">
              {announcement(mix)}
            </p>
            <span className="hidden flex-1 min-[961px]:block" />
            <PracticeControls />
            <Downloads mix={mix} />
            <Button
              size="sm"
              className="pointer-coarse:h-12"
              disabled={mix.plan === null || mix.rendering !== null}
              onClick={() => controller.output.render()}
            >
              {mix.output !== null && !mix.current ? "Render again" : "Render mix"}
            </Button>
          </div>
        </div>
      </Surface>
    </footer>
  );
}
