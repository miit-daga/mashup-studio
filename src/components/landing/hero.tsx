import { ButtonLink } from "@/components/glass/button-link";
import { Surface } from "@/components/glass/surface";
import { Safari } from "@/components/magicui/safari";
import { CONTAINER } from "./container";

const SHOT_ALT =
  "The studio with four example tracks made into a medley: the Make my medley panel, the first song with its suggested part highlighted on its waveform, the mix settings beside it, and the mix timeline with all four songs along the bottom.";

/** The first screen: what the studio does, the way in, and a picture of it. */
export function Hero() {
  return (
    <section
      id="top"
      aria-labelledby="hero-title"
      className={`${CONTAINER} pt-44 pb-24 max-sm:pt-32 max-sm:pb-16`}
    >
      <h1 id="hero-title" className="text-hero">
        One medley from your songs,
        <br />
        cut on the bar
      </h1>
      <p className="mt-6 max-w-[52ch] text-lead text-muted">
        Add each song as an audio file or a YouTube link and choose the part you want.{" "}
        <span translate="no">Mashup Studio</span> moves every cut to the nearest bar, crossfades
        each change of song and exports an MP3, right in your browser.
      </p>
      <div className="mt-8 flex flex-wrap items-center gap-6">
        <ButtonLink href="/studio/" variant="primary">
          Open the studio
        </ButtonLink>
        <p className="text-caption-2 text-muted">
          Free, no account. Your songs never leave your computer.
        </p>
      </div>
      <figure className="mt-16 max-sm:mt-12">
        <Surface className="rounded-[20px] p-2 max-sm:rounded-[16px] max-sm:p-1">
          <Safari
            url="mashup.miitdaga.in/studio"
            imageSrc="/img/studio.jpg"
            role="img"
            aria-label={SHOT_ALT}
            className="rounded-[12px]"
          />
        </Surface>
        <figcaption className="px-2 pt-3 text-caption-2 text-muted">
          Example: four freely licensed tracks by Kevin MacLeod, made into a medley in one press.
        </figcaption>
      </figure>
    </section>
  );
}
