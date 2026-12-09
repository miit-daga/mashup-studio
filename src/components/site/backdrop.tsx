/**
 * The warm layer behind every page: soft amber light fields on the dark ground and a few faint
 * waveforms. The glass needs something behind it to bend; this gives it that without competing
 * with the text (muted text stays above 4.5:1 on the brightest spot). It never moves, so the
 * glass repaints only when the page scrolls, and reduced motion needs nothing extra.
 */

const WAVES = [
  { y: 120, amplitude: 26, period: 260, opacity: 0.09 },
  { y: 150, amplitude: 14, period: 180, opacity: 0.06 },
  { y: 640, amplitude: 34, period: 340, opacity: 0.07 },
  { y: 676, amplitude: 18, period: 220, opacity: 0.05 },
] as const;

const WIDTH = 1600;

/** A smooth wave across the viewBox: one quadratic segment per half period. */
export function wavePath(y: number, amplitude: number, period: number): string {
  const half = period / 2;
  const segments: string[] = [`M0 ${String(y)}`];
  for (let x = 0, up = true; x < WIDTH; x += half, up = !up) {
    const peak = up ? y - amplitude : y + amplitude;
    segments.push(`Q${String(x + half / 2)} ${String(peak)} ${String(x + half)} ${String(y)}`);
  }
  return segments.join(" ");
}

export function Backdrop() {
  return (
    <div aria-hidden className="site-backdrop pointer-events-none fixed inset-0 -z-10">
      <svg
        className="absolute inset-0 size-full"
        viewBox={`0 0 ${String(WIDTH)} 800`}
        preserveAspectRatio="xMidYMid slice"
        focusable="false"
      >
        {WAVES.map((wave) => (
          <path
            key={wave.y}
            d={wavePath(wave.y, wave.amplitude, wave.period)}
            fill="none"
            stroke="#f0b45b"
            strokeOpacity={wave.opacity}
            strokeWidth={1.5}
          />
        ))}
      </svg>
    </div>
  );
}
