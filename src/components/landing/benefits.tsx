import { Surface } from "@/components/glass/surface";
import { CONTAINER, SECTION } from "./container";
import { Reveal } from "./reveal";
import { StatFigure, type StatFigureProps } from "./stat-figure";

interface Benefit {
  readonly figure: StatFigureProps;
  readonly note: string;
  readonly title: string;
  readonly body: string;
}

const BENEFITS: readonly Benefit[] = [
  {
    figure: { value: 2, unit: "ms" },
    note: "beat accuracy on test tracks",
    title: "Cuts land on the bar",
    body: "Your start and end times move to the nearest bar line, so no song stops halfway through a beat.",
  },
  {
    figure: { value: 1, unit: "s" },
    note: "with two songs playing at once",
    title: "Fades you can hear",
    body: "The outgoing song fades over two bars and ends at your end time. The next one rises underneath it, so two vocals never fight.",
  },
  {
    figure: { value: 0.3, unit: "dB", decimals: 1 },
    note: "loudness spread in our sample",
    title: "Even volume from song to song",
    body: "Each part is measured and matched, then the medley is mastered to streaming loudness with peaks kept below clipping.",
  },
  {
    figure: { value: 0, unit: "%" },
    note: "speed change unless you ask",
    title: "Songs keep their own speed",
    body: "Tempo matching is off by default. Turn it on and choose how far a song may stretch, up to 16%.",
  },
  {
    figure: { value: 320, unit: "kbps" },
    note: "MP3, plus a 24 bit WAV",
    title: "Your files stay on your computer",
    body: "Songs are analyzed, mixed and exported inside your browser. Nothing is uploaded.",
  },
];

/** The promise in two lines, between the example and the details. */
export function Statement() {
  return (
    <section aria-label="What Mashup Studio does" className={`${CONTAINER} py-32 max-sm:py-24`}>
      <Reveal>
        <p className="max-w-[22ch] text-heading-2">
          Every cut lands on the bar.
          <br />
          <span className="text-muted">Every song fades out before the next one takes over.</span>
        </p>
      </Reveal>
    </section>
  );
}

/** Five rows, each a figure, a claim and the reason behind it. */
export function Benefits() {
  return (
    <section id="benefits" aria-labelledby="benefits-title" className={SECTION}>
      <Reveal>
        <h2 id="benefits-title" className="mb-12 text-heading-2 max-sm:mb-8">
          Why it sounds finished
        </h2>
      </Reveal>
      <ul className="flex flex-col gap-4">
        {BENEFITS.map((benefit) => (
          <li key={benefit.title}>
            <Reveal>
              <Surface className="grid grid-cols-[15rem_minmax(0,1fr)_minmax(0,1.4fr)] items-baseline gap-8 p-8 max-lg:grid-cols-[11.25rem_minmax(0,1fr)] max-sm:grid-cols-1 max-sm:gap-2 max-sm:p-5">
                <p className="flex flex-col gap-1">
                  <StatFigure {...benefit.figure} />
                  <span className="text-caption-2 text-muted">{benefit.note}</span>
                </p>
                <h3 className="text-title-2">{benefit.title}</h3>
                <p className="max-w-[56ch] text-body-3 text-muted max-lg:col-start-2 max-sm:col-start-auto">
                  {benefit.body}
                </p>
              </Surface>
            </Reveal>
          </li>
        ))}
      </ul>
    </section>
  );
}
