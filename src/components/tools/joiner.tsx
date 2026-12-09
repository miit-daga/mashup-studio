"use client";

import { type RefObject, useEffect, useRef, useState } from "react";
import { Button } from "@/components/glass/button";
import { TextField, Toggle } from "@/components/glass/fields";
import { Surface } from "@/components/glass/surface";
import type { ExportJob } from "@/engine/tools";
import { joinedLength } from "@/engine/tools/join";
import { formatTime, moveItem } from "@/lib/time";
import { nextSongId, type ToolDeps } from "./deps";
import { DropZone } from "./drop-zone";
import { attempt, loadFile, progressText, runExport } from "./files";
import { fadeSeconds } from "./format";
import { type JoinAction, JoinList, type JoinSong } from "./join-list";
import { SavedLink, useSavedFile } from "./saved-link";
import { useToolDeps } from "./use-tool-deps";

/** The engine works at 44.1 kHz; lengths are estimated in its samples. */
const RATE = 44_100;

/** What keyboard focus should land on after the list changes. */
interface FocusTarget {
  readonly id: string;
  readonly action: JoinAction;
}

/** The target after `action` on the song at `index`: the same button, or a neighbour's Remove. */
function focusAfter(
  songs: readonly JoinSong[],
  index: number,
  action: JoinAction,
): FocusTarget | null {
  const id = songs[index]?.id;
  if (id === undefined) return null;
  if (action !== "remove") return { id, action };
  const neighbour = songs[index + 1] ?? songs[index - 1];
  return neighbour === undefined ? null : { id: neighbour.id, action: "remove" };
}

/** Keyboard focus stays on the button that was pressed, wherever its song moved. */
function useKeepFocus(
  list: RefObject<HTMLOListElement | null>,
  focusRef: RefObject<FocusTarget | null>,
  songs: readonly JoinSong[],
): void {
  useEffect(() => {
    const target = focusRef.current;
    if (target === null) return;
    focusRef.current = null;
    const selector = `[data-song="${target.id}"] [data-action="${target.action}"]`;
    const button = list.current?.querySelector(selector);
    if (button instanceof HTMLElement) button.focus();
  }, [list, focusRef, songs]);
}

/** The song list: songs load one at a time, so a stack of long files never fills the memory. */
function useJoinSongs(deps: ToolDeps) {
  const [songs, setSongs] = useState<readonly JoinSong[]>([]);
  const queue = useRef<Promise<void>>(Promise.resolve());
  const removed = useRef(new Set<string>());
  const list = useRef<HTMLOListElement>(null);
  const focusRef = useRef<FocusTarget | null>(null);

  const update = (id: string, change: Partial<JoinSong>): void => {
    setSongs((now) => now.map((song) => (song.id === id ? { ...song, ...change } : song)));
  };

  const load = async (song: JoinSong, file: File): Promise<void> => {
    const analysis = await attempt(
      "adding a song to join",
      () =>
        loadFile(deps, song.id, file, (fraction, message) => {
          update(song.id, { status: progressText(fraction, message) });
        }),
      (message) => {
        update(song.id, { status: message, failed: true });
      },
    );
    // A song removed while it loaded is released as soon as the engine has it.
    if (removed.current.has(song.id)) deps.engine().drop(song.id);
    else if (analysis !== null)
      update(song.id, { analysis, status: formatTime(analysis.duration, 0) });
  };

  const add = (files: readonly File[]): void => {
    for (const file of files) {
      const song: JoinSong = {
        id: nextSongId(),
        name: file.name,
        status: "Waiting for the files before it",
        analysis: null,
        failed: false,
      };
      setSongs((now) => [...now, song]);
      queue.current = queue.current.then(() => load(song, file));
    }
  };

  const act = (id: string, action: JoinAction): void => {
    const index = songs.findIndex((song) => song.id === id);
    const song = songs[index];
    if (song === undefined) return;
    if (action === "remove") {
      removed.current.add(id);
      if (song.analysis !== null) deps.engine().drop(id);
      focusRef.current = focusAfter(songs, index, action);
      setSongs(songs.filter((item) => item.id !== id));
      return;
    }
    focusRef.current = { id, action };
    setSongs(moveItem(songs, index, action === "up" ? index - 1 : index + 1));
  };

  useKeepFocus(list, focusRef, songs);

  return { songs, add, act, list };
}

/** Join songs: whole files in list order, an equal-power crossfade between each pair. */
export function Joiner() {
  const deps = useToolDeps();
  const { songs, add, act, list } = useJoinSongs(deps);
  const [crossfade, setCrossfade] = useState("6");
  const [match, setMatch] = useState(true);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const { saved, save } = useSavedFile();

  const ready = songs.filter((song) => song.analysis !== null);
  const loading = songs.some((song) => song.analysis === null && !song.failed);
  const unavailable = busy || loading || ready.length < 2;

  const download = async (format: "mp3" | "wav"): Promise<void> => {
    const job: ExportJob = {
      kind: "join",
      ids: ready.map((song) => song.id),
      crossfade: fadeSeconds(crossfade),
      matchLoudness: match,
    };
    setBusy(true);
    const result = await runExport(deps, job, format, setStatus);
    setBusy(false);
    if (result !== null) save(result.bytes, `Joined songs.${format}`);
  };

  return (
    <section aria-label="Join songs" className="flex flex-col gap-4">
      <DropZone multiple onFiles={add} />
      {songs.length === 0 ? null : <JoinList songs={songs} onAction={act} listRef={list} />}
      <Surface className="flex flex-col gap-5 p-6 max-sm:p-4">
        <JoinSettings
          crossfade={crossfade}
          onCrossfade={setCrossfade}
          match={match}
          onMatch={setMatch}
        />
        <JoinLength songs={ready} crossfade={crossfade} />
        <div className="flex flex-wrap gap-3">
          <Button
            variant="primary"
            disabled={unavailable}
            focusableWhenDisabled
            onClick={() => download("mp3")}
          >
            Save MP3
          </Button>
          <Button disabled={unavailable} focusableWhenDisabled onClick={() => download("wav")}>
            Save WAV
          </Button>
        </div>
        <p role="status" className="text-body-6 text-muted">
          {status}
        </p>
        <SavedLink saved={saved} />
      </Surface>
    </section>
  );
}

interface JoinSettingsProps {
  readonly crossfade: string;
  readonly onCrossfade: (value: string) => void;
  readonly match: boolean;
  readonly onMatch: (on: boolean) => void;
}

function JoinSettings({ crossfade, onCrossfade, match, onMatch }: JoinSettingsProps) {
  return (
    <div className="flex flex-wrap items-end gap-x-6 gap-y-4">
      <TextField
        id="join-crossfade"
        label="Crossfade, seconds"
        className="w-48 max-sm:w-full"
        type="number"
        min={0}
        max={30}
        step={0.5}
        inputMode="decimal"
        clearable={false}
        value={crossfade}
        onValueChange={onCrossfade}
      />
      <div className="flex min-h-12 items-center">
        <Toggle label="Match loudness" size="lg" checked={match} onChange={onMatch} />
      </div>
    </div>
  );
}

function JoinLength({
  songs,
  crossfade,
}: {
  readonly songs: readonly JoinSong[];
  readonly crossfade: string;
}) {
  const lengths = songs.map((song) => Math.round((song.analysis?.duration ?? 0) * RATE));
  const seconds = joinedLength(lengths, fadeSeconds(crossfade) * RATE) / RATE;
  return (
    <p aria-live="polite" className="text-body-6 tabular-nums">
      {songs.length < 2
        ? "Add at least two songs."
        : `Length of the joined file: ${formatTime(seconds, 0)}`}
    </p>
  );
}
