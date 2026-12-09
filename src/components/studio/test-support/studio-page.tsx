import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { expect, vi } from "vitest";
import { decodeAudio } from "@/boundary/decode";
import type { Engine, Rendered } from "@/boundary/engine-client";
import { rememberHelper } from "@/boundary/saved-state";
import { loadSongFile } from "@/boundary/store";
import { MemoryStorage } from "@/boundary/test-support/memory-storage";
import { notify, Toaster } from "@/components/glass/toast";
import { makePlan } from "@/engine/plan";
import { gridAnalysis } from "@/engine/test-support/signals";
import type { Analysis, Plan, ProjectInput } from "@/engine/types";
import { DEFAULT_SETTINGS, newRow, type Row, type Transition } from "@/lib/studio/model";
import type { DragKit } from "../drag-kit";
import { DRAG_KIT } from "../song-drag";
import { StudioController } from "../studio-controller";
import { StudioView } from "../studio-view";

/**
 * The studio page with a real controller and loader over a fake engine. Test files must mock
 * @/boundary/decode, @/boundary/helper, @/boundary/log and @/boundary/store.
 */

/** A 40 s song at 120 BPM with a waveform, as the engine would describe it. */
export function analysisFixture(extra: Partial<Analysis> = {}): Analysis {
  return {
    ...gridAnalysis(120, 0.5),
    key: { tonic: 0, mode: "major", name: "C major", camelot: "8B", confidence: 0.9 },
    peaks: Array.from({ length: 800 }, (_, i) => (i % 10) / 10),
    ...extra,
  };
}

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

export function fakeEngine() {
  return {
    load: vi.fn<Engine["load"]>(() => Promise.resolve(analysisFixture())),
    drop: vi.fn<Engine["drop"]>(),
    plan: vi.fn<Engine["plan"]>((project) => Promise.resolve(planOf(project))),
    render: vi.fn<Engine["render"]>((project) => Promise.resolve(rendered(project))),
  };
}

export type FakeEngine = ReturnType<typeof fakeEngine>;

/** A song whose audio the browser still has, kept from 0:04 to 0:20. */
export const storedSong = (title: string): Partial<Row> => ({
  source: "file",
  origin: `${title}.mp3`,
  title,
  start: "0:04",
  end: "0:20",
});

export interface OpenOptions {
  readonly transitions?: readonly Transition[];
  /** The helper has answered on this computer before. */
  readonly helperSeen?: boolean;
  readonly engine?: FakeEngine;
  /** Drag and drop for the song list; on by default, null for the page without it. */
  readonly dragKit?: DragKit | null;
}

/** A fresh, empty localStorage for the page (Node's own one is not a browser's). */
function emptyStorage(): void {
  vi.stubGlobal("localStorage", new MemoryStorage());
}

export function openStudio(rows: readonly Partial<Row>[], options: OpenOptions = {}) {
  emptyStorage();
  if (options.helperSeen === true) rememberHelper();
  vi.mocked(decodeAudio).mockResolvedValue({
    left: new Float32Array(4),
    right: new Float32Array(4),
    sampleRate: 44_100,
  });
  vi.mocked(loadSongFile).mockResolvedValue(new Blob(["RIFF"]));
  const saved = rows.map((row) => ({ ...newRow(), ...row }));
  const engine = options.engine ?? fakeEngine();
  const reload = vi.fn<() => void>();
  const controller = new StudioController({
    saved: { rows: saved, transitions: options.transitions ?? [], settings: DEFAULT_SETTINGS },
    engine,
    toast: (notice) => {
      notify(notice);
    },
    reload,
  });
  const view = render(
    <>
      <StudioView
        controller={controller}
        dragKit={options.dragKit === undefined ? DRAG_KIT : options.dragKit}
      />
      <Toaster />
    </>,
  );
  return {
    controller,
    studio: controller.studio,
    engine,
    reload,
    view,
    keys: saved.map((row) => row.key),
  };
}

/** Opens the studio with stored songs and waits until every one is analyzed. */
export async function openReady(count: number, options: OpenOptions = {}) {
  const titles = Array.from({ length: count }, (_, i) => storedSong(`Song ${String(i + 1)}`));
  const opened = openStudio(titles, options);
  await waitFor(() => {
    expect(opened.keys.every((key) => opened.studio.ready(key))).toBe(true);
  });
  return opened;
}

/** Opens ready songs and waits for the mix to be planned. */
export async function openPlanned(count = 2, options: OpenOptions = {}) {
  const opened = await openReady(count, options);
  await waitFor(() => {
    expect(opened.studio.plan).not.toBeNull();
  });
  return opened;
}

/** Every song card, in order. */
export const cards = (): HTMLElement[] => screen.getAllByRole("article");

export function card(index: number): HTMLElement {
  const found = cards()[index];
  if (found === undefined) throw new Error(`No song card ${String(index)}`);
  return found;
}

/** The title line of each card, without the screen reader's "Song n:" prefix. */
export const titles = (): string[] =>
  cards().map((node) => {
    const heading = within(node).getByRole("heading", { level: 3 });
    return heading.textContent.replace(/^Song \d+: /, "");
  });

export const inCard = (index: number) => within(card(index));

/** Picks `option` in the glass select labelled `label`, inside `root` (the page by default). */
export async function choose(
  label: string,
  option: string,
  root: HTMLElement = document.body,
): Promise<void> {
  fireEvent.click(within(root).getByRole("combobox", { name: label }));
  const item = await screen.findByRole("option", { name: option });
  fireEvent.click(item);
}

/** Lets pending promises (engine replies, the plan timer) settle inside act. */
export async function settle(ms = 0): Promise<void> {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, ms));
  });
}

/** Holds the next render until the test finishes it; reports the progress callback it got. */
export function heldRender(engine: FakeEngine) {
  const held: { progress: (fraction: number, message: string) => void; finish: () => void } = {
    progress: () => undefined,
    finish: () => undefined,
  };
  engine.render.mockImplementationOnce(
    (project, _preview, onProgress) =>
      new Promise((resolve) => {
        held.progress = onProgress ?? held.progress;
        held.finish = () => {
          resolve(rendered(project));
        };
      }),
  );
  return held;
}

/** An element the test needs, found by a data attribute. */
export function part(selector: string): HTMLElement {
  const found = document.querySelector(selector);
  if (!(found instanceof HTMLElement)) throw new Error(`Missing ${selector}`);
  return found;
}

export const rect = (left: number, width: number): DOMRect => new DOMRect(left, 0, width, 40);

/** The drop zone of song `index`. */
export function dropZone(index: number): HTMLElement {
  const zone = inCard(index)
    .getByText(/Drop (an audio|another) file/)
    .closest("label");
  if (zone === null) throw new Error("No drop zone");
  return zone;
}
