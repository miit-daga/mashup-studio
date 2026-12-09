import { camelot } from "../engine/music";
import { suggestOrder } from "../engine/order";
import type { OrderSong } from "../engine/order-cost";
import { find } from "./dom";
import type { Row } from "./model";
import type { Studio } from "./studio";

/**
 * "Suggest an order" above the song list. Only songs with audio move, into the places songs with
 * audio had; transitions stay with their places in the list. The previous order can be restored.
 */

const MIN_SONGS = 3;

const sameSongs = (a: readonly Row[], b: readonly Row[]): boolean =>
  a.length === b.length && a.every((row) => b.some((other) => other.key === row.key));

export class OrderView {
  private readonly box = find(document, "#order", HTMLElement);
  private readonly button = find(document, "#btn-order", HTMLButtonElement);
  private readonly keepFirst = find(document, "#order-keep", HTMLInputElement);
  private readonly text = find(document, "#order-text", HTMLElement);
  private readonly undo = find(document, "#btn-order-undo", HTMLButtonElement);
  private previous: readonly Row[] | null = null;

  constructor(
    private readonly studio: Studio,
    /** Runs before the rows move, so playback tied to a position stops. */
    private readonly beforeMove: () => void,
  ) {}

  bind(): void {
    this.button.addEventListener("click", () => {
      this.suggest();
    });
    this.undo.addEventListener("click", () => {
      this.restore();
    });
  }

  /** Places in the list of songs whose audio is ready, with what the order search needs. */
  private readySongs(): { readonly slots: number[]; readonly songs: OrderSong[] } {
    const slots: number[] = [];
    const songs: OrderSong[] = [];
    this.studio.saved.rows.forEach((row, slot) => {
      const analysis = this.studio.runtimeOf(row.key).analysis;
      if (!this.studio.ready(row.key) || analysis === null) return;
      slots.push(slot);
      songs.push({
        bpm: analysis.bpm * (row.tempoMult ?? 1),
        camelot: camelot(analysis.key.tonic + row.pitch, analysis.key.mode),
        lufs: analysis.lufs,
      });
    });
    return { slots, songs };
  }

  update(): void {
    const rows = this.studio.saved.rows;
    this.box.hidden = rows.length < MIN_SONGS;
    this.button.disabled = this.readySongs().slots.length < MIN_SONGS;
    if (this.previous !== null && !sameSongs(this.previous, rows)) {
      this.previous = null;
      this.text.textContent = "";
    }
    this.undo.hidden = this.previous === null;
  }

  private suggest(): void {
    const rows = this.studio.saved.rows;
    const { slots, songs } = this.readySongs();
    const order = suggestOrder(songs, { keepFirst: this.keepFirst.checked });
    // The k-th ready place gets the song the suggestion puts k-th.
    const next = [...rows];
    slots.forEach((slot, k) => {
      const row = rows[slots[order[k] ?? k] ?? slot];
      if (row !== undefined) next[slot] = row;
    });
    if (next.every((row, i) => row === rows[i])) {
      this.previous = null;
      this.text.textContent = "The current order already changes tempo and key smoothly.";
      this.update();
      return;
    }
    this.beforeMove();
    this.previous = rows;
    this.studio.setRows(next);
    this.text.textContent = `New order: ${next.map((row) => row.title || "Untitled").join(", ")}.`;
    this.studio.changed(true);
  }

  private restore(): void {
    if (this.previous === null) return;
    this.beforeMove();
    this.studio.setRows(this.previous);
    this.previous = null;
    this.text.textContent = "Back to your order.";
    this.studio.changed(true);
  }
}
