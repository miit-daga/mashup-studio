"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/glass/button";
import { Surface } from "@/components/glass/surface";
import type { ExportFormat } from "@/engine/tools";
import type { Analysis } from "@/engine/types";
import { formatTime, parseTime } from "@/lib/time";
import { CutFields } from "./cut-fields";
import { CutWave } from "./cut-wave";
import { nextSongId, type ToolDeps } from "./deps";
import { DropZone } from "./drop-zone";
import { attempt, loadFile, progressText, runExport, type SavedFile } from "./files";
import { baseName, type CutForm, readCut } from "./format";
import { SavedLink, useSavedFile } from "./saved-link";
import { useCutPlayer } from "./use-cut-player";
import { useToolDeps } from "./use-tool-deps";

interface OpenSong {
  readonly id: string;
  readonly name: string;
  readonly analysis: Analysis;
  /** The original file, for listening from any point. */
  readonly url: string;
}

const NO_FORM: CutForm = { start: "0:00", end: "", fadeIn: "0", fadeOut: "0" };

/** Lets go of a song: in the engine, and its object URL. */
function release(deps: ToolDeps, song: OpenSong | null): void {
  if (song === null) return;
  deps.engine().drop(song.id);
  URL.revokeObjectURL(song.url);
}

/** Opening a file: it replaces the song before it, and the form starts on the whole song. */
function useOpenSong(deps: ToolDeps, status: (text: string) => void) {
  const [song, setSong] = useState<OpenSong | null>(null);
  const [form, setForm] = useState<CutForm>(NO_FORM);
  const current = useRef<OpenSong | null>(null);

  const open = async (file: File, before: () => void): Promise<void> => {
    before();
    release(deps, current.current);
    current.current = null;
    setSong(null);
    const id = nextSongId();
    const analysis = await attempt(
      "opening a file to cut",
      () =>
        loadFile(deps, id, file, (fraction, message) => {
          status(progressText(fraction, message));
        }),
      status,
    );
    if (analysis === null) return;
    const opened = { id, name: file.name, analysis, url: URL.createObjectURL(file) };
    current.current = opened;
    setSong(opened);
    setForm({ ...NO_FORM, end: formatTime(Math.ceil(analysis.duration * 10) / 10, 1) });
    status("");
  };

  useEffect(
    () => () => {
      release(deps, current.current);
    },
    [deps],
  );

  return { song, form, setForm, open };
}

/** The audio cutter: one file, a waveform with start and end handles, fades, preview, export. */
export function Cutter() {
  const deps = useToolDeps();
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const { audioRef, events, ...player } = useCutPlayer(setStatus);
  const { song, form, setForm, open } = useOpenSong(deps, setStatus);
  const { saved, save } = useSavedFile();

  const change = (field: keyof CutForm, value: string): void => {
    setForm((now) => ({ ...now, [field]: value }));
    // A preview of the old times would be misleading.
    if (player.hasPreview()) player.forget();
  };

  const render = async (format: ExportFormat): Promise<Uint8Array | null> => {
    if (song === null) return null;
    const { cut, problem } = readCut(form, song.analysis.duration);
    if (cut === null) {
      setStatus(problem);
      return null;
    }
    setBusy(true);
    const result = await runExport(deps, { kind: "cut", id: song.id, ...cut }, format, setStatus);
    setBusy(false);
    return result?.bytes ?? null;
  };

  const download = async (format: "mp3" | "wav"): Promise<void> => {
    const bytes = await render(format);
    if (bytes !== null && song !== null) save(bytes, `${baseName(song.name)} (cut).${format}`);
  };

  return (
    <section aria-label="Audio cutter" className="flex flex-col gap-4">
      <DropZone
        multiple={false}
        onFiles={([file]) => {
          if (file !== undefined) void open(file, player.forget);
        }}
      />
      <p role="status" className="text-body-6 text-muted">
        {status}
      </p>
      {song === null ? null : (
        <CutEditor
          song={song}
          form={form}
          busy={busy}
          onChange={change}
          player={player}
          actions={{ render, download }}
          saved={saved}
        />
      )}
      {/* biome-ignore lint/a11y/useMediaCaption: plays the visitor's own song, which has no captions. */}
      <audio ref={audioRef} preload="none" {...events} />
    </section>
  );
}

interface CutEditorProps {
  readonly song: OpenSong;
  readonly form: CutForm;
  readonly busy: boolean;
  readonly onChange: (field: keyof CutForm, value: string) => void;
  readonly player: Omit<ReturnType<typeof useCutPlayer>, "audioRef" | "events">;
  readonly actions: {
    readonly render: (format: ExportFormat) => Promise<Uint8Array | null>;
    readonly download: (format: "mp3" | "wav") => Promise<void>;
  };
  readonly saved: SavedFile | null;
}

/** The open song: waveform, fields, the length of the cut, and the three actions. */
function CutEditor({ song, form, busy, onChange, player, actions, saved }: CutEditorProps) {
  const { render, download } = actions;
  const toggle = async (): Promise<void> => {
    if (player.playing) {
      player.pause();
      return;
    }
    await player.playPreview(() => render("preview"));
  };
  return (
    <Surface className="flex flex-col gap-5 p-6 max-sm:p-4">
      <p className="min-w-0 text-title-3 break-words">{song.name}</p>
      <CutWave
        analysis={song.analysis}
        start={parseTime(form.start)}
        end={parseTime(form.end)}
        onMove={(handle, seconds) => {
          onChange(handle, formatTime(seconds, 1));
        }}
        onListen={(seconds) => {
          player.play(song.url, seconds);
        }}
      />
      <p className="text-body-6 text-muted">
        Drag the white handles to move the start and end. Tap the waveform to listen from there.
      </p>
      <CutFields form={form} onChange={onChange} />
      <CutLength form={form} duration={song.analysis.duration} />
      <div className="flex flex-wrap gap-3">
        <Button disabled={busy} focusableWhenDisabled onClick={toggle}>
          {player.playing ? "Stop" : "Play the cut"}
        </Button>
        <Button
          variant="primary"
          disabled={busy}
          focusableWhenDisabled
          onClick={() => download("mp3")}
        >
          Save MP3
        </Button>
        <Button disabled={busy} focusableWhenDisabled onClick={() => download("wav")}>
          Save WAV
        </Button>
      </div>
      <SavedLink saved={saved} />
    </Surface>
  );
}

function CutLength({ form, duration }: { readonly form: CutForm; readonly duration: number }) {
  const { cut, problem } = readCut(form, duration);
  const text = cut === null ? problem : `Length of the cut: ${formatTime(cut.end - cut.start, 1)}`;
  return (
    <p aria-live="polite" className="text-body-6 tabular-nums">
      {text}
    </p>
  );
}
