import { vi } from "vitest";
import { decodeAudio } from "../../boundary/decode";
import type { Engine, Rendered } from "../../boundary/engine-client";
import { rememberHelper } from "../../boundary/saved-state";
import { loadSongFile } from "../../boundary/store";
import { makePlan } from "../../engine/plan";
import type { Plan, ProjectInput } from "../../engine/types";
import { App } from "../app";
import { find } from "../dom";
import { Loader } from "../loader";
import { DEFAULT_SETTINGS, newRow, type Row, type Transition } from "../model";
import { Studio } from "../studio";
import { analysisFixture } from "./fixtures";
import { loadPage, manualFrames } from "./page";

/**
 * The studio page with a real App and Loader over a fake engine. Test files must mock
 * ../boundary/decode, ../boundary/helper, ../boundary/log and ../boundary/store.
 */

const planOf = (project: ProjectInput): Plan =>
  makePlan(project, new Map(project.songs.map((song) => [song.id, analysisFixture()])));

export function rendered(
  project: ProjectInput,
  mp3: Uint8Array | null = new Uint8Array([3]),
): Rendered {
  return {
    plan: planOf(project),
    wav: new Uint8Array([1, 2]),
    mp3,
    duration: 30,
    lufs: -14,
    peakDb: -1,
  };
}

function fakeEngine() {
  return {
    load: vi.fn<Engine["load"]>(() => Promise.resolve(analysisFixture())),
    drop: vi.fn<Engine["drop"]>(),
    plan: vi.fn<Engine["plan"]>((project) => Promise.resolve(planOf(project))),
    render: vi.fn<Engine["render"]>((project) => Promise.resolve(rendered(project))),
  };
}

/** A song whose audio the browser still has, kept from 0:04 to 0:20. */
export const storedSong = (title: string): Partial<Row> => ({
  source: "file",
  origin: `${title}.mp3`,
  title,
  start: "0:04",
  end: "0:20",
});

export function openStudio(
  rows: readonly Partial<Row>[],
  transitions: readonly Transition[] = [],
  helperSeen = false,
) {
  loadPage("legacy/studio/index.html");
  if (helperSeen) rememberHelper();
  const frames = manualFrames();
  vi.mocked(decodeAudio).mockResolvedValue({
    left: new Float32Array(4),
    right: new Float32Array(4),
    sampleRate: 44_100,
  });
  vi.mocked(loadSongFile).mockResolvedValue(new Blob(["RIFF"]));
  const saved = rows.map((row) => ({ ...newRow(), ...row }));
  const studio = new Studio({ rows: saved, transitions, settings: DEFAULT_SETTINGS });
  const engine = fakeEngine();
  new App(studio, engine, new Loader(studio, engine)).start();
  return { studio, engine, frames, keys: saved.map((row) => row.key) };
}

export const cards = (): HTMLElement[] => [
  ...document.querySelectorAll<HTMLElement>("#songs .song"),
];

/** The element matching `selector` inside song card `index`. */
export function inCard<T extends HTMLElement>(
  index: number,
  selector: string,
  type: abstract new () => T,
): T {
  const card = cards()[index];
  if (card === undefined) throw new Error(`No song card ${String(index)}`);
  return find(card, selector, type);
}

export const button = (selector: string): HTMLButtonElement =>
  find(document, selector, HTMLButtonElement);
