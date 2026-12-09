/**
 * What a hand-over from one song to the next costs when ordering a medley: the tempo gap (half
 * and double time count as close), the distance on the Camelot wheel and, a little, any drop in
 * loudness.
 */

export interface OrderSong {
  readonly bpm: number;
  /** Camelot key, "9A". */
  readonly camelot: string;
  /** Integrated loudness, LUFS. */
  readonly lufs: number;
}

/** An 8% tempo gap costs as much as a clashing key. */
const TEMPO_UNIT = Math.log(1.08);
const TEMPO_CAP = 3;
/** Per dB the next song is quieter: small, so tempo and key decide first. */
const DROP_PER_DB = 0.05;
const NEAR_KEY = 0.25;
const DIAGONAL_KEY = 0.75;

/** Tempo distance in units of 8%, treating half and double time as the same tempo. */
export function tempoCost(from: number, to: number): number {
  if (from <= 0 || to <= 0) return TEMPO_CAP;
  const gap = Math.min(...[0.5, 1, 2].map((m) => Math.abs(Math.log((to * m) / from))));
  return Math.min(TEMPO_CAP, gap / TEMPO_UNIT);
}

/**
 * 0 for the same key; small for a neighbour on the Camelot wheel or the relative major or
 * minor; 1 or more for anything further.
 */
export function keyCost(from: string, to: string): number {
  const steps = (((Number.parseInt(to, 10) - Number.parseInt(from, 10)) % 12) + 12) % 12;
  const distance = Math.min(steps, 12 - steps);
  const sameLetter = from.slice(-1) === to.slice(-1);
  if (distance === 0) return sameLetter ? 0 : NEAR_KEY;
  if (distance === 1) return sameLetter ? NEAR_KEY : DIAGONAL_KEY;
  return 1 + 0.1 * (distance - 2);
}

export function transitionCost(from: OrderSong, to: OrderSong): number {
  const drop = Math.max(0, from.lufs - to.lufs);
  return tempoCost(from.bpm, to.bpm) + keyCost(from.camelot, to.camelot) + DROP_PER_DB * drop;
}

export type Costs = (from: number, to: number) => number;

export function costTable(songs: readonly OrderSong[]): Costs {
  const n = songs.length;
  const table = new Float64Array(n * n);
  songs.forEach((a, i) => {
    songs.forEach((b, j) => {
      table[i * n + j] = transitionCost(a, b);
    });
  });
  return (from, to) => table[from * n + to] ?? 0;
}

export function pathCost(order: readonly number[], cost: Costs): number {
  let total = 0;
  for (let i = 1; i < order.length; i++) total += cost(order[i - 1] ?? 0, order[i] ?? 0);
  return total;
}

/** Total cost of playing the songs in `order`. */
export function orderCost(songs: readonly OrderSong[], order: readonly number[]): number {
  return pathCost(order, costTable(songs));
}
