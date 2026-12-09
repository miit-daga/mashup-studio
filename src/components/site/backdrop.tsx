/**
 * The warm layer behind every page, the picture the glass bends: amber, orange and wine light
 * fields on the dark ground, crossed every so often by a band of sound, a vibrating string of
 * lines or a row of waveform bars. Glass shows itself by what it bends, so the bands have real
 * lines and edges in them. Nothing is brighter than the muted text allows (4.5:1 at the
 * brightest point; the bottom of the page, where the footer's fainter text sits, fades to the
 * ground).
 *
 * It scrolls with the page (absolute, as tall as the page) instead of being pinned to the
 * window: glass over the page then keeps its picture while the page scrolls, and the glass
 * library paints it underneath the page's content, where it is. It never moves by itself, so
 * reduced motion needs nothing extra.
 */

const WIDTH = 1600;
const HEIGHT = 440;
const MIDDLE = HEIGHT / 2;

/**
 * A smooth wave across the band, from `shift` px before its left edge: one quadratic curve per
 * half period, the first written out and the rest as smooth continuations (`t`), each of which
 * mirrors the curve before it, so crests and troughs alternate.
 */
export function wavePath(y: number, amplitude: number, period: number, shift = 0): string {
  const half = period / 2;
  const curves = Math.ceil((WIDTH + shift) / half);
  const first = `M${String(-shift)} ${String(y)}q${String(half / 2)} ${String(-amplitude)} ${String(half)} 0`;
  return first + `t${String(half)} 0`.repeat(curves - 1);
}

/**
 * A string of sound: the same wave drawn again a little further along each time, so the lines
 * braid into a ribbon. No point is crossed by more than two of them, so the ribbon never adds
 * up to a bright spot behind text.
 */
const STRING_LINES = 7;

function stringLines(amplitude: number, period: number, shift: number) {
  return Array.from({ length: STRING_LINES }, (_, line) => {
    const edge = Math.abs(line - (STRING_LINES - 1) / 2) / ((STRING_LINES - 1) / 2);
    return {
      d: wavePath(
        MIDDLE,
        amplitude,
        period,
        shift + Math.round((line * period) / (3 * STRING_LINES)),
      ),
      // The outer lines are the brightest.
      opacity: Math.round(12 + 10 * edge) / 100,
    };
  });
}

/** A row of waveform bars, as a recorded song looks: loud and quiet passages, every bar its own height. */
const BAR_STEP = 9;

export function barsPath(height: number, seed: number): string {
  const bars: string[] = [];
  for (let x = 5; x < WIDTH; x += BAR_STEP) {
    const swell = Math.abs(Math.sin(x * 0.0041 + seed) * Math.sin(x * 0.0123 + seed * 2));
    const grain = 0.65 + 0.35 * Math.abs(Math.sin(x * 1.37 + seed));
    const half = Math.max(3, Math.round((height / 2) * (0.12 + 0.88 * swell) * grain));
    bars.push(`M${String(x)} ${String(MIDDLE - half)}v${String(2 * half)}`);
  }
  return bars.join("");
}

type Band =
  | {
      readonly kind: "string";
      readonly top: number;
      readonly amplitude: number;
      readonly period: number;
      readonly shift: number;
    }
  | { readonly kind: "bars"; readonly top: number; readonly height: number; readonly seed: number };

/** Where the bands cross the page, from the top. Past the page's end they are cut off. */
export const BANDS: readonly Band[] = [
  { kind: "string", top: -150, amplitude: 70, period: 760, shift: 120 },
  { kind: "bars", top: 520, height: 150, seed: 1.3 },
  { kind: "string", top: 1150, amplitude: 90, period: 980, shift: 420 },
  { kind: "bars", top: 1900, height: 170, seed: 4.1 },
  { kind: "string", top: 2600, amplitude: 80, period: 860, shift: 260 },
  { kind: "bars", top: 3350, height: 150, seed: 2.7 },
  { kind: "string", top: 4050, amplitude: 95, period: 1040, shift: 60 },
  { kind: "bars", top: 4800, height: 170, seed: 5.6 },
  { kind: "string", top: 5500, amplitude: 75, period: 820, shift: 340 },
  { kind: "bars", top: 6250, height: 150, seed: 3.4 },
  { kind: "string", top: 6950, amplitude: 90, period: 940, shift: 180 },
  { kind: "bars", top: 7700, height: 160, seed: 0.6 },
];

function BandArt({ band }: { readonly band: Band }) {
  if (band.kind === "bars") {
    return (
      <path
        d={barsPath(band.height, band.seed)}
        stroke="#f0b45b"
        strokeOpacity={0.16}
        strokeWidth={3.5}
        strokeLinecap="round"
      />
    );
  }
  return (
    <>
      {stringLines(band.amplitude, band.period, band.shift).map((line) => (
        <path
          key={line.d}
          d={line.d}
          fill="none"
          stroke="#f0b45b"
          strokeOpacity={line.opacity}
          strokeWidth={1.5}
        />
      ))}
    </>
  );
}

export function Backdrop() {
  return (
    <div
      aria-hidden
      className="site-backdrop pointer-events-none absolute inset-0 -z-10 overflow-hidden"
    >
      <div className="site-backdrop-bands absolute inset-x-0 top-0 overflow-hidden">
        {BANDS.map((band) => (
          <svg
            key={band.top}
            className="absolute inset-x-0 w-full"
            style={{ top: band.top, height: HEIGHT }}
            viewBox={`0 0 ${String(WIDTH)} ${String(HEIGHT)}`}
            preserveAspectRatio="xMidYMid slice"
            focusable="false"
            fill="none"
          >
            <BandArt band={band} />
          </svg>
        ))}
      </div>
    </div>
  );
}
