import { camelot } from "@/engine/music";
import { suggestOrder } from "@/engine/order";
import type { OrderSong } from "@/engine/order-cost";
import type { Row } from "@/lib/studio/model";
import type { Studio } from "@/lib/studio/studio";

/**
 * "Suggest an order" above the song list. Only songs with audio move, into the places songs with
 * audio had; transitions stay with their places in the list. The previous order can be restored.
 */

export const MIN_ORDER_SONGS = 3;

const sameSongs = (a: readonly Row[], b: readonly Row[]): boolean =>
  a.length === b.length && a.every((row) => b.some((other) => other.key === row.key));

/** Places in the list of songs whose audio is ready, with what the order search needs. */
export function readySongs(studio: Studio): {
  readonly slots: number[];
  readonly songs: OrderSong[];
} {
  const slots: number[] = [];
  const songs: OrderSong[] = [];
  studio.saved.rows.forEach((row, slot) => {
    const analysis = studio.runtimeOf(row.key).analysis;
    if (!studio.ready(row.key) || analysis === null) return;
    slots.push(slot);
    songs.push({
      bpm: analysis.bpm * (row.tempoMult ?? 1),
      camelot: camelot(analysis.key.tonic + row.pitch, analysis.key.mode),
      lufs: analysis.lufs,
    });
  });
  return { slots, songs };
}

export class OrderFlow {
  /** What the last suggestion did, for the status line. */
  text = "";
  private previous: readonly Row[] | null = null;

  constructor(
    private readonly studio: Studio,
    /** Runs before the rows move, so playback tied to a position stops. */
    private readonly beforeMove: () => void,
    private readonly emit: () => void,
  ) {}

  get canUndo(): boolean {
    return this.previous !== null;
  }

  /** After any change: an undo only applies to the same songs it was made for. */
  sync(): void {
    if (this.previous !== null && !sameSongs(this.previous, this.studio.saved.rows)) {
      this.previous = null;
      this.text = "";
    }
  }

  suggest(keepFirst: boolean): void {
    const rows = this.studio.saved.rows;
    const { slots, songs } = readySongs(this.studio);
    const order = suggestOrder(songs, { keepFirst });
    // The k-th ready place gets the song the suggestion puts k-th.
    const next = [...rows];
    slots.forEach((slot, k) => {
      const row = rows[slots[order[k] ?? k] ?? slot];
      if (row !== undefined) next[slot] = row;
    });
    if (next.every((row, i) => row === rows[i])) {
      this.previous = null;
      this.text = "The current order already changes tempo and key smoothly.";
      this.emit();
      return;
    }
    this.beforeMove();
    this.previous = rows;
    this.studio.setRows(next);
    this.text = `New order: ${next.map((row) => row.title || "Untitled").join(", ")}.`;
    this.studio.changed(true);
  }

  undo(): void {
    if (this.previous === null) return;
    this.beforeMove();
    this.studio.setRows(this.previous);
    this.previous = null;
    this.text = "Back to your order.";
    this.studio.changed(true);
  }
}
