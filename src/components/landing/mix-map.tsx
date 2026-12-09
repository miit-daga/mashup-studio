import { formatTime } from "@/components/tools/time";
import type { Medley } from "./medley-data";
import { LANES, songPaths, VIEW } from "./stage-math";

/** One song drawn on the map: its lane, waveform and gain line. */
interface DrawnSong {
  readonly index: number;
  readonly title: string;
  readonly left: number;
  readonly top: number;
  readonly wave: string;
  readonly gain: string;
}

function drawSongs(data: Medley | null): DrawnSong[] {
  if (data === null) return [];
  return data.songs.flatMap((song, index) => {
    const lane = LANES[index % 2] ?? LANES[0];
    const paths = songPaths(song.amp, song.gain, lane);
    if (paths === null) return [];
    const left = (song.on / data.duration) * 100;
    return [{ index, title: song.title, left, top: ((lane - 86) / VIEW.height) * 100, ...paths }];
  });
}

const PLAYED = "stage-played";

/** The waveforms, dim; the part already played lit, with its volume lines. */
function MixWaves({ songs }: { readonly songs: readonly DrawnSong[] }) {
  return (
    <svg
      viewBox={`0 0 ${String(VIEW.width)} ${String(VIEW.height)}`}
      preserveAspectRatio="none"
      focusable="false"
      className="size-full overflow-visible"
    >
      <defs>
        <clipPath id={PLAYED}>
          <rect data-stage="played" x="0" y="0" width="0" height={VIEW.height} />
        </clipPath>
      </defs>
      <g className="fill-fg/12">
        {songs.map((song) => (
          <path key={song.index} d={song.wave} />
        ))}
      </g>
      <g className="fill-fg/78" clipPath={`url(#${PLAYED})`}>
        {songs.map((song) => (
          <path key={song.index} d={song.wave} />
        ))}
      </g>
      <g
        className="fill-none stroke-accent stroke-2"
        clipPath={`url(#${PLAYED})`}
        strokeLinejoin="round"
      >
        {songs.map((song) => (
          <path key={song.index} d={song.gain} vectorEffect="non-scaling-stroke" />
        ))}
      </g>
    </svg>
  );
}

/**
 * The whole mix at a glance: each song's waveform in one of two lanes, the volume line above
 * it, a mark at each change of song, and the playhead with a dot riding the loudest song.
 * Drawn for sighted visitors; the table beside it says the same to screen readers. The frame
 * loop finds the parts it moves by their `data-stage` names.
 */
export function MixMap({ data }: { readonly data: Medley | null }) {
  const songs = drawSongs(data);
  return (
    <div
      data-stage="map"
      aria-hidden="true"
      className="relative min-h-30 flex-[0_1_360px] max-lg:basis-70 max-sm:basis-[36svh]"
    >
      <MixWaves songs={songs} />
      {songs.map((song) => (
        <span
          key={song.index}
          className="absolute -translate-y-full pb-1 font-mono text-[12px] leading-4 tracking-[0.04em] whitespace-nowrap text-faint"
          style={{ left: `${String(song.left)}%`, top: `${String(song.top)}%` }}
        >
          {song.index + 1}
          <span className="max-sm:hidden"> {song.title}</span>
        </span>
      ))}
      {data?.transitions.map((tr) => (
        <span
          key={tr.at}
          className="absolute inset-y-0 w-px bg-line-strong"
          style={{ left: `${String((tr.at / data.duration) * 100)}%` }}
        />
      ))}
      <div data-stage="playhead" className="absolute -inset-y-2 left-0 -ml-px w-0.5 bg-accent" />
      <div
        data-stage="rider"
        className="absolute top-0 left-0 -mt-1.5 -ml-1.5 size-3 rounded-full bg-accent shadow-[0_0_0_2px_var(--color-ground)]"
      />
    </div>
  );
}

/** The songs of the mix as a table, for screen readers. */
export function MixTable({ data }: { readonly data: Medley | null }) {
  return (
    <table className="sr-only">
      <caption>Songs in the example medley</caption>
      <thead>
        <tr>
          <th scope="col">Song</th>
          <th scope="col">Part of the original</th>
          <th scope="col">Place in the mix</th>
        </tr>
      </thead>
      <tbody>
        {data?.songs
          .filter((song) => song.gain.some((gain) => gain > 0))
          .map((song) => (
            <tr key={song.title}>
              <td>{song.title}</td>
              <td>{`${formatTime(song.start)} to ${formatTime(song.end)}`}</td>
              <td>{`${formatTime(song.on)} to ${formatTime(song.off)}`}</td>
            </tr>
          ))}
      </tbody>
    </table>
  );
}
