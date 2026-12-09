import { describe, expect, it } from "vitest";
import { suggestOrder } from "./order";
import { costTable, type OrderSong, pathCost } from "./order-cost";

const song = (bpm: number, camelot = "8B", lufs = -14): OrderSong => ({ bpm, camelot, lufs });

/** What handing over from `from` to `to` costs. */
const handOver = (from: OrderSong, to: OrderSong): number => costTable([from, to])(0, 1);

/** Total cost of playing the songs in `order`. */
const orderCost = (songs: readonly OrderSong[], order: readonly number[]): number =>
  pathCost(order, costTable(songs));

function permutations(items: readonly number[]): number[][] {
  if (items.length <= 1) return [[...items]];
  return items.flatMap((item, i) =>
    permutations([...items.slice(0, i), ...items.slice(i + 1)]).map((rest) => [item, ...rest]),
  );
}

/** The lowest total cost over every order, by brute force. */
function bruteForceBest(songs: readonly OrderSong[], keepFirst: boolean): number {
  const all = permutations(songs.map((_, i) => i)).filter((p) => !keepFirst || p[0] === 0);
  return Math.min(...all.map((p) => orderCost(songs, p)));
}

/** Seeded songs with spread-out tempos, keys and loudness. */
function randomSongs(count: number, seed: number): OrderSong[] {
  let state = seed;
  const next = (): number => {
    state = (state * 1103515245 + 12345) % 2147483648;
    return state / 2147483648;
  };
  return Array.from({ length: count }, () =>
    song(
      80 + Math.round(next() * 80),
      `${String(1 + Math.floor(next() * 12))}${next() < 0.5 ? "A" : "B"}`,
      -20 + next() * 12,
    ),
  );
}

const isMonotonic = (values: readonly number[]): boolean =>
  values.every((v, i) => i === 0 || v >= (values[i - 1] ?? 0)) ||
  values.every((v, i) => i === 0 || v <= (values[i - 1] ?? 0));

describe("tempo cost", () => {
  it.each([
    [120, 120, 0],
    [120, 60, 0],
    [60, 120, 0],
    [100, 108, 1],
    [108, 100, 1],
  ])("%i to %i BPM costs %f", (from, to, cost) => {
    expect(handOver(song(from), song(to))).toBeCloseTo(cost, 6);
  });

  it.each([
    [90, 128],
    [0, 120],
  ])("caps the cost of %i to %i BPM", (from, to) => {
    expect(handOver(song(from), song(to))).toBe(3);
  });
});

describe("key cost", () => {
  it.each([
    ["8B", "8B", 0],
    ["8B", "9B", 0.25],
    ["12A", "1A", 0.25],
    ["8B", "8A", 0.25],
    ["8B", "9A", 0.75],
    ["8B", "10B", 1],
    ["1A", "7A", 1.4],
  ])("%s to %s costs %f", (from, to, cost) => {
    expect(handOver(song(120, from), song(120, to))).toBeCloseTo(cost, 6);
  });
});

describe("loudness cost", () => {
  it("only charges for getting quieter, and only a little", () => {
    expect(handOver(song(120, "8B", -16), song(120, "8B", -10))).toBe(0);
    expect(handOver(song(120, "8B", -10), song(120, "8B", -14))).toBeCloseTo(0.2, 6);
  });
});

describe("suggestOrder", () => {
  it("puts songs in tempo order when keys and loudness match", () => {
    const songs = [song(120), song(140), song(128), song(110)];
    expect(suggestOrder(songs, { keepFirst: false }).map((i) => songs[i]?.bpm)).toEqual([
      110, 120, 128, 140,
    ]);
  });

  it("treats half time as close: a 61 BPM song sits next to a 120 BPM one", () => {
    const songs = [song(90), song(120), song(61)];
    const order = suggestOrder(songs, { keepFirst: false });
    expect(Math.abs(order.indexOf(1) - order.indexOf(2))).toBe(1);
  });

  it("walks the Camelot wheel instead of jumping across it", () => {
    const songs = [song(120, "8B"), song(120, "10B"), song(120, "9B")];
    expect(suggestOrder(songs, { keepFirst: true })).toEqual([0, 2, 1]);
  });

  it("builds energy when tempo and key are equal", () => {
    const songs = [song(120, "8B", -16), song(120, "8B", -10), song(120, "8B", -13)];
    expect(suggestOrder(songs, { keepFirst: false })).toEqual([0, 2, 1]);
  });

  it("keeps the first song first when asked", () => {
    const songs = [song(128), song(110), song(120), song(140)];
    expect(suggestOrder(songs, { keepFirst: true })).toEqual([0, 3, 2, 1]);
  });

  it("leaves an order alone that is already as smooth as it gets", () => {
    expect(suggestOrder([song(120), song(120), song(120)], { keepFirst: false })).toEqual([
      0, 1, 2,
    ]);
  });

  it("leaves two songs alone", () => {
    expect(suggestOrder([song(140), song(100)], { keepFirst: false })).toEqual([0, 1]);
  });

  it.each([1, 2, 3, 4])("finds the cheapest order of 7 songs (seed %i)", (seed) => {
    const songs = randomSongs(7, seed);
    const order = suggestOrder(songs, { keepFirst: false });
    expect(order.toSorted((a, b) => a - b)).toEqual([0, 1, 2, 3, 4, 5, 6]);
    expect(orderCost(songs, order)).toBeCloseTo(bruteForceBest(songs, false), 9);
  });

  it.each([5, 6])("finds the cheapest order of 8 songs with the first kept (seed %i)", (seed) => {
    const songs = randomSongs(8, seed);
    const order = suggestOrder(songs, { keepFirst: true });
    expect(order[0]).toBe(0);
    expect(orderCost(songs, order)).toBeCloseTo(bruteForceBest(songs, true), 9);
  });

  it("orders 12 songs by tempo with the greedy search and 2-opt", () => {
    const tempos = [124, 100, 136, 112, 104, 128, 116, 132, 108, 120, 140, 96];
    const songs = tempos.map((bpm) => song(bpm));
    const order = suggestOrder(songs, { keepFirst: false });
    expect(order.toSorted((a, b) => a - b)).toEqual(tempos.map((_, i) => i));
    expect(isMonotonic(order.map((i) => tempos[i] ?? 0))).toBe(true);
  });

  it("keeps the first of 10 songs in place with the greedy search", () => {
    const songs = randomSongs(10, 9);
    const order = suggestOrder(songs, { keepFirst: true });
    expect(order[0]).toBe(0);
    expect(order.toSorted((a, b) => a - b)).toEqual(songs.map((_, i) => i));
    expect(orderCost(songs, order)).toBeLessThanOrEqual(
      orderCost(
        songs,
        songs.map((_, i) => i),
      ),
    );
  });
});
