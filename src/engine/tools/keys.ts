import { camelot, keyName } from "../music";
import type { Mode } from "../types";

/** A key by its Camelot code and its name, for the key finder's "mixes well with" list. */
export interface KeyChoice {
  readonly camelot: string;
  readonly name: string;
}

const MODES: readonly Mode[] = ["minor", "major"];

const ALL_KEYS: readonly KeyChoice[] = MODES.flatMap((mode) =>
  Array.from({ length: 12 }, (_, tonic) => ({
    camelot: camelot(tonic, mode),
    name: keyName(tonic, mode),
  })),
);

const wheel = (n: number): number => ((((n - 1) % 12) + 12) % 12) + 1;

/**
 * The classic harmonic-mixing neighbours of a Camelot code: one step down and one step up the
 * wheel with the same letter, and the relative major or minor (same number, other letter).
 */
export function mixableKeys(code: string): KeyChoice[] {
  const match = /^(\d{1,2})([AB])$/.exec(code);
  if (match === null) return [];
  const number = Number(match[1]);
  const letter = match[2] ?? "A";
  const other = letter === "A" ? "B" : "A";
  const codes = [
    `${String(wheel(number - 1))}${letter}`,
    `${String(wheel(number + 1))}${letter}`,
    `${String(number)}${other}`,
  ];
  return codes.flatMap((wanted) => ALL_KEYS.filter((key) => key.camelot === wanted));
}
