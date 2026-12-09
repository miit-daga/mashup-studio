/**
 * Suggests a running order so tempo and key change smoothly from song to song, with a gentle
 * preference for getting louder. Each hand-over has a cost; the order with the lowest total is
 * found exactly for up to 8 songs (dynamic programming over subsets) and by a greedy walk
 * improved with 2-opt beyond that.
 */

export interface OrderSong {
  readonly bpm: number;
  /** Camelot key, "9A". */
  readonly camelot: string;
  /** Integrated loudness, LUFS. */
  readonly lufs: number;
}

export interface OrderOptions {
  /** Leave song 0 where it is and order the rest after it. */
  readonly keepFirst: boolean;
}

const EXACT_LIMIT = 8;
/** An 8% tempo gap costs as much as a clashing key. */
const TEMPO_UNIT = Math.log(1.08);
const TEMPO_CAP = 3;
/** Per dB the next song is quieter: small, so tempo and key decide first. */
const DROP_PER_DB = 0.05;
const NEAR_KEY = 0.25;
const DIAGONAL_KEY = 0.75;
const MAX_PASSES = 50;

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

type Costs = (from: number, to: number) => number;

function costTable(songs: readonly OrderSong[]): Costs {
  const n = songs.length;
  const table = new Float64Array(n * n);
  songs.forEach((a, i) => {
    songs.forEach((b, j) => {
      table[i * n + j] = transitionCost(a, b);
    });
  });
  return (from, to) => table[from * n + to] ?? 0;
}

function pathCost(order: readonly number[], cost: Costs): number {
  let total = 0;
  for (let i = 1; i < order.length; i++) total += cost(order[i - 1] ?? 0, order[i] ?? 0);
  return total;
}

/** Total cost of playing the songs in `order`. */
export function orderCost(songs: readonly OrderSong[], order: readonly number[]): number {
  return pathCost(order, costTable(songs));
}

/** Cheapest path through all n songs (Held-Karp), starting at song 0 when `keepFirst`. */
function exactOrder(n: number, cost: Costs, keepFirst: boolean): number[] {
  const full = (1 << n) - 1;
  const best = new Float64Array((full + 1) * n).fill(Number.POSITIVE_INFINITY);
  const parent = new Int8Array((full + 1) * n).fill(-1);
  for (let i = 0; i < (keepFirst ? 1 : n); i++) best[(1 << i) * n + i] = 0;
  for (let mask = 1; mask <= full; mask++) {
    for (let last = 0; last < n; last++) {
      const here = best[mask * n + last] ?? Number.POSITIVE_INFINITY;
      if (here === Number.POSITIVE_INFINITY) continue;
      extend({ best, parent, n, cost }, mask, last, here);
    }
  }
  return walkBack(best, parent, n);
}

interface Table {
  readonly best: Float64Array;
  readonly parent: Int8Array;
  readonly n: number;
  readonly cost: Costs;
}

function extend(table: Table, mask: number, last: number, here: number): void {
  const { best, parent, n, cost } = table;
  for (let next = 0; next < n; next++) {
    if ((mask & (1 << next)) !== 0) continue;
    const slot = (mask | (1 << next)) * n + next;
    const value = here + cost(last, next);
    if (value < (best[slot] ?? Number.POSITIVE_INFINITY)) {
      best[slot] = value;
      parent[slot] = last;
    }
  }
}

function walkBack(best: Float64Array, parent: Int8Array, n: number): number[] {
  let mask = (1 << n) - 1;
  let last = 0;
  for (let i = 1; i < n; i++)
    if ((best[mask * n + i] ?? 0) < (best[mask * n + last] ?? 0)) last = i;
  const order: number[] = [];
  while (last >= 0) {
    order.unshift(last);
    const previous = parent[mask * n + last] ?? -1;
    mask &= ~(1 << last);
    last = previous;
  }
  return order;
}

/** Nearest-neighbour walk from `start`. */
function greedyFrom(n: number, cost: Costs, start: number): number[] {
  const order = [start];
  const left = new Set(Array.from({ length: n }, (_, i) => i).filter((i) => i !== start));
  while (left.size > 0) {
    const from = order.at(-1) ?? start;
    let pick = -1;
    for (const i of left) if (pick < 0 || cost(from, i) < cost(from, pick)) pick = i;
    order.push(pick);
    left.delete(pick);
  }
  return order;
}

/** The best order made by reversing one stretch of `order`, or null if none is cheaper. */
function bestReversal(order: readonly number[], cost: Costs, from: number): number[] | null {
  let best: number[] | null = null;
  let bestValue = pathCost(order, cost) - 1e-9;
  for (let i = from; i < order.length - 1; i++) {
    for (let k = i + 1; k < order.length; k++) {
      const candidate = [
        ...order.slice(0, i),
        ...order.slice(i, k + 1).reverse(),
        ...order.slice(k + 1),
      ];
      const value = pathCost(candidate, cost);
      if (value < bestValue) [best, bestValue] = [candidate, value];
    }
  }
  return best;
}

/** 2-opt: keeps reversing stretches while that lowers the total; position 0 stays if `fixed`. */
function twoOpt(start: readonly number[], cost: Costs, fixed: boolean): number[] {
  let order = [...start];
  for (let pass = 0; pass < MAX_PASSES; pass++) {
    const better = bestReversal(order, cost, fixed ? 1 : 0);
    if (better === null) break;
    order = better;
  }
  return order;
}

function heuristicOrder(n: number, cost: Costs, keepFirst: boolean): number[] {
  const starts = keepFirst ? [0] : Array.from({ length: n }, (_, i) => i);
  const walks = starts.map((s) => twoOpt(greedyFrom(n, cost, s), cost, keepFirst));
  let best = walks[0] ?? [];
  for (const walk of walks) if (pathCost(walk, cost) < pathCost(best, cost)) best = walk;
  return best;
}

/**
 * Indices of `songs` in the suggested order. The current order comes back unchanged when it is
 * already as smooth as the best one found.
 */
export function suggestOrder(songs: readonly OrderSong[], options: OrderOptions): number[] {
  const n = songs.length;
  const current = Array.from({ length: n }, (_, i) => i);
  if (n < 3) return current;
  const cost = costTable(songs);
  const found =
    n <= EXACT_LIMIT
      ? exactOrder(n, cost, options.keepFirst)
      : heuristicOrder(n, cost, options.keepFirst);
  return pathCost(current, cost) <= pathCost(found, cost) + 1e-9 ? current : found;
}
