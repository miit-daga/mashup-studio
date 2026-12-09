/** The studio's shared look: song colours, icons and the classes several views repeat. */

/** One colour per song, in list order, on its number, waveform and overview block. */
const SONG_COLORS = [
  "#6ea8fe",
  "#f2a65a",
  "#5fc48a",
  "#e07fa4",
  "#b39cf2",
  "#d9c35a",
  "#5ec4c7",
  "#e38b6a",
] as const;

export const colorOf = (index: number): string =>
  SONG_COLORS[index % SONG_COLORS.length] ?? "#a3a29a";

/** A glass icon button: 40 px on desktop, 48 px where the pointer is a finger. */
export const ICON_BUTTON = "w-10 px-0! pointer-coarse:h-12 pointer-coarse:w-12";

/** The Add song button, where focus goes after a song is removed. */
export const ADD_SONG_ID = "add-song";

/** Small print under a control: hints, notes, warnings. */
export const NOTE = "text-body-6 text-muted";

/** The mix bar's play button, where focus goes once a medley is made. */
export const PLAY_MIX_ID = "play-mix";

const PATHS = {
  grip: "M104,60A12,12,0,1,1,92,48,12,12,0,0,1,104,60Zm60,12a12,12,0,1,0-12-12A12,12,0,0,0,164,72ZM92,116a12,12,0,1,0,12,12A12,12,0,0,0,92,116Zm72,0a12,12,0,1,0,12,12A12,12,0,0,0,164,116ZM92,184a12,12,0,1,0,12,12A12,12,0,0,0,92,184Zm72,0a12,12,0,1,0,12,12A12,12,0,0,0,164,184Z",
  up: "M205.66,117.66a8,8,0,0,1-11.32,0L136,59.31V216a8,8,0,0,1-16,0V59.31L61.66,117.66a8,8,0,0,1-11.32-11.32l72-72a8,8,0,0,1,11.32,0l72,72A8,8,0,0,1,205.66,117.66Z",
  down: "M205.66,149.66l-72,72a8,8,0,0,1-11.32,0l-72-72a8,8,0,0,1,11.32-11.32L120,196.69V40a8,8,0,0,1,16,0V196.69l58.34-58.35a8,8,0,0,1,11.32,11.32Z",
  remove:
    "M205.66,194.34a8,8,0,0,1-11.32,11.32L128,139.31,61.66,205.66a8,8,0,0,1-11.32-11.32L116.69,128,50.34,61.66A8,8,0,0,1,61.66,50.34L128,116.69l66.34-66.35a8,8,0,0,1,11.32,11.32L139.31,128Z",
  play: "M240,128a15.74,15.74,0,0,1-7.6,13.51L88.32,229.65a16,16,0,0,1-16.2.3A15.86,15.86,0,0,1,64,216.13V39.87a15.86,15.86,0,0,1,8.12-13.82,16,16,0,0,1,16.2.3L232.4,114.49A15.74,15.74,0,0,1,240,128Z",
  pause:
    "M216,48V208a16,16,0,0,1-16,16H160a16,16,0,0,1-16-16V48a16,16,0,0,1,16-16h40A16,16,0,0,1,216,48ZM96,32H56A16,16,0,0,0,40,48V208a16,16,0,0,0,16,16H96a16,16,0,0,0,16-16V48a16,16,0,0,0-16-16Z",
} as const;

export type IconName = keyof typeof PATHS;

/** A 16 px icon in the text colour; the button around it carries the name. */
export function Icon({ name }: { readonly name: IconName }) {
  return (
    <svg viewBox="0 0 256 256" width="16" height="16" aria-hidden="true" fill="currentColor">
      <path d={PATHS[name]} />
    </svg>
  );
}
