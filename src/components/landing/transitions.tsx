import type { ReactNode } from "react";
import { Surface } from "@/components/glass/surface";
import { SECTION } from "./container";
import { Reveal } from "./reveal";

/** White is the song that ends, grey the song that comes in, a faint line a point in time. */
const OUT = "stroke-fg";
const IN = "stroke-[#7f7d73]";
const MARK = "stroke-line-strong [stroke-width:1]";

interface Kind {
  readonly id: string;
  readonly name: string;
  readonly label: ReactNode;
  readonly note: string;
  readonly description: string;
  readonly lines: readonly { readonly d: string; readonly look: string; readonly line?: boolean }[];
}

const KINDS: readonly Kind[] = [
  {
    id: "d1",
    name: "Crossfade",
    label: (
      <>
        Crossfade <span className="text-muted">(default)</span>
      </>
    ),
    note: "The cleanest choice when both parts have vocals.",
    description:
      "The ending song falls to silence over two bars while the next song rises during the last part of that fall.",
    lines: [
      { d: "M124 66 C 150 66 154 6 196 6", look: IN },
      { d: "M4 6 L 60 6 C 120 6 130 66 164 66 L 196 66", look: OUT },
    ],
  },
  {
    id: "d2",
    name: "Blend with bass swap",
    label: "Blend with bass swap",
    note: "A long overlap for instrumental intros and outros.",
    description:
      "Both songs play together for a long stretch and cross in the middle, where the bass changes songs.",
    lines: [
      { d: "M4 66 C 70 66 130 6 196 6", look: IN },
      { d: "M4 6 C 70 6 130 66 196 66", look: OUT },
      { d: "M100 0 V 72", look: MARK },
    ],
  },
  {
    id: "d3",
    name: "Filter sweep",
    label: "Filter sweep",
    note: "The ending song thins out while the next one opens up.",
    description:
      "The ending song thins out from the bass up while the next song opens from a muffled start.",
    lines: [
      { d: "M4 66 C 50 64 84 44 100 24 S 150 6 196 6", look: IN },
      { d: "M4 6 L 100 6 C 134 8 160 56 196 66", look: OUT },
    ],
  },
  {
    id: "d4",
    name: "Echo out",
    label: "Echo out",
    note: "The last beat repeats and fades away.",
    description:
      "The ending song stops and repeats in shrinking echoes while the next song starts on its first bar.",
    lines: [
      { d: "M4 6 L 88 6 L 88 66", look: OUT },
      {
        d: "M106 34 V 66 M122 46 V 66 M138 54 V 66 M154 60 V 66",
        look: `${OUT} opacity-70 [stroke-width:1.5]`,
      },
      { d: "M88 66 V 6 L 196 6", look: IN },
    ],
  },
  {
    id: "d5",
    name: "Cut on the beat",
    label: "Cut on the beat",
    note: "A clean switch exactly on the bar line.",
    description: "The ending song stops and the next song starts at the same bar line.",
    lines: [
      { d: "M4 6 L 100 6 L 100 66", look: OUT },
      { d: "M104 66 L 104 6 L 196 6", look: IN },
    ],
  },
];

function Diagram({ kind }: { readonly kind: Kind }) {
  return (
    <svg
      viewBox="0 0 200 72"
      role="img"
      aria-labelledby={`${kind.id}-t ${kind.id}-d`}
      className="aspect-[200/72] h-auto w-full overflow-visible"
    >
      <title id={`${kind.id}-t`}>{kind.name}</title>
      <desc id={`${kind.id}-d`}>{kind.description}</desc>
      {kind.lines.map((line) => (
        <path
          key={line.d}
          d={line.d}
          className={`fill-none stroke-2 ${line.look}`}
          strokeLinecap="round"
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
        />
      ))}
    </svg>
  );
}

/** The five transitions, each with a diagram of how the two songs' volumes move. */
export function Transitions() {
  return (
    <section id="transitions" aria-labelledby="transitions-title" className={SECTION}>
      <Reveal>
        <h2 id="transitions-title" className="text-heading-2">
          Five ways to change songs
        </h2>
        <p className="mt-4 mb-12 max-w-[60ch] text-lead text-muted max-sm:mb-8">
          In each diagram, white is the volume of the song that ends and grey is the song that comes
          in.
        </p>
      </Reveal>
      <div className="grid grid-cols-5 gap-4 max-lg:grid-cols-3 max-md:grid-cols-2 max-sm:grid-cols-1">
        {KINDS.map((kind, index) => (
          <Reveal key={kind.id} delay={index * 0.05}>
            <Surface className="flex h-full flex-col gap-2 p-5 max-sm:grid max-sm:grid-cols-[7rem_minmax(0,1fr)] max-sm:items-start max-sm:gap-x-4 max-sm:gap-y-1 max-sm:p-4">
              <div className="mb-4 max-sm:row-span-2 max-sm:mb-0">
                <Diagram kind={kind} />
              </div>
              <h3 className="text-title-3">{kind.label}</h3>
              <p className="text-body-6 text-muted">{kind.note}</p>
            </Surface>
          </Reveal>
        ))}
      </div>
    </section>
  );
}
