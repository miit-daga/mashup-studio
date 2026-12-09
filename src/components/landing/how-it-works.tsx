import { Surface } from "@/components/glass/surface";
import { SECTION } from "./container";
import { Reveal } from "./reveal";

const STEPS: readonly { readonly title: string; readonly body: string }[] = [
  {
    title: "Add songs and times",
    body: "Drop in an audio file or paste a YouTube link for each song, in play order, then set the start and end of the part you want.",
  },
  {
    title: "Choose how songs change",
    body: "Crossfade is the default. Preview any change of song, or drag the handles on a waveform to move a cut.",
  },
  {
    title: "Render and download",
    body: "One click mixes, masters and exports the medley. Change anything and render again.",
  },
];

/** Three steps beside a heading that stays in view on wide screens. */
export function HowItWorks() {
  return (
    <section id="how" aria-labelledby="how-title" className={SECTION}>
      <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] items-start gap-12 max-md:grid-cols-1 max-md:gap-8">
        <Reveal className="sticky top-32 max-md:static">
          <h2 id="how-title" className="text-heading-2">
            How it works
          </h2>
        </Reveal>
        <Reveal>
          <Surface className="p-8 max-sm:p-5">
            <ol className="flex flex-col divide-y divide-line">
              {STEPS.map((step, index) => (
                <li key={step.title} className="py-8 first:pt-0 last:pb-0">
                  <h3 className="mb-2 flex items-baseline gap-3 text-title-2">
                    <span
                      aria-hidden="true"
                      className="font-mono text-[0.875rem] text-faint tabular-nums"
                    >
                      {index + 1}
                    </span>
                    {step.title}
                  </h3>
                  <p className="max-w-[56ch] ps-[1.3rem] text-body-3 text-muted">{step.body}</p>
                </li>
              ))}
            </ol>
          </Surface>
        </Reveal>
      </div>
    </section>
  );
}
