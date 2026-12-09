import type { Engine } from "../boundary/engine-client";
import {
  decodeRecipe,
  encodeRecipe,
  type Recipe,
  recipePayload,
  shareUrl,
} from "../boundary/recipe";
import { deleteSongFile } from "../boundary/store";
import type { MixSettings } from "../engine/types";
import { find, toast } from "./dom";
import type { Loader } from "./loader";
import { newRow } from "./model";
import type { Studio } from "./studio";

/**
 * "Share" copies a link holding the medley's recipe; opening such a link loads the recipe,
 * after asking when it would replace songs already in the studio.
 */

const LINK_CONTENTS = "It holds song names, YouTube links, file names and times; no audio.";

export interface ShareHost {
  readonly studio: Studio;
  readonly engine: Engine;
  readonly loader: Loader;
  /** Puts settings that changed outside the settings panel into it. */
  readonly showSettings: (settings: MixSettings) => void;
  /** Runs before the songs are replaced, so playback stops. */
  readonly beforeReplace: () => void;
}

export class Share {
  private readonly panel = find(document, "#share-panel", HTMLElement);
  private readonly field = find(document, "#share-link", HTMLInputElement);
  private readonly dialog = find(document, "#dlg-replace", HTMLDialogElement);
  private opening = false;

  constructor(private readonly host: ShareHost) {}

  bind(): void {
    find(document, "#btn-share", HTMLButtonElement).addEventListener(
      "click",
      () => void this.share(),
    );
    find(document, "#btn-share-close", HTMLButtonElement).addEventListener("click", () => {
      this.panel.hidden = true;
    });
    window.addEventListener("hashchange", () => void this.openLink());
  }

  private hasSongs(): boolean {
    return this.host.studio.saved.rows.some((row) => row.source !== null);
  }

  private async share(): Promise<void> {
    if (!this.hasSongs()) {
      toast("Add a song before sharing.");
      return;
    }
    const url = shareUrl(location.origin, await encodeRecipe(this.host.studio.saved));
    try {
      await navigator.clipboard.writeText(url);
      this.panel.hidden = true;
      toast(`Link copied. ${LINK_CONTENTS}`);
    } catch {
      this.field.value = url;
      this.panel.hidden = false;
      this.field.focus();
      this.field.select();
    }
  }

  /** Opens a medley link in the address bar; true when it replaced the studio's songs. */
  async openLink(): Promise<boolean> {
    const payload = recipePayload(location.hash);
    // Some browsers report a hash change for the same link; it is opened once.
    if (payload === null || this.opening) return false;
    this.opening = true;
    try {
      const decoded = await decodeRecipe(payload);
      if ("error" in decoded) {
        toast(decoded.error);
        return false;
      }
      if (!(await this.confirmOpen(decoded.recipe))) return false;
      this.apply(decoded.recipe);
      return true;
    } finally {
      // A reload must not apply the link again.
      history.replaceState(null, "", location.pathname + location.search);
      this.opening = false;
    }
  }

  /**
   * Asks first when the link would replace songs or start downloads: a link is written by someone
   * else, so it must not make the helper fetch videos on this computer without a click.
   */
  private confirmOpen(recipe: Recipe): Promise<boolean> {
    const replacing = this.hasSongs();
    const youtube = recipe.rows.filter((row) => row.source === "youtube").length;
    if (!replacing && youtube === 0) return Promise.resolve(true);
    const dialog = this.dialog;
    const lines: string[] = [];
    if (replacing) {
      lines.push("It replaces the songs in your studio. Their audio is removed from this browser.");
    }
    if (youtube === 1) {
      lines.push(
        "It has 1 YouTube song. The helper on your computer downloads it when you open it.",
      );
    } else if (youtube > 1) {
      lines.push(
        `It has ${String(youtube)} YouTube songs. The helper on your computer downloads them when you open it.`,
      );
    }
    find(dialog, ".dlg-body", HTMLElement).textContent = lines.join(" ");
    find(dialog, ".act-keep", HTMLButtonElement).textContent = replacing
      ? "Keep my songs"
      : "Not now";
    find(dialog, ".act-replace", HTMLButtonElement).textContent = replacing
      ? "Replace my songs"
      : "Open the medley";
    return new Promise((resolve) => {
      const answer = (replace: boolean): void => {
        dialog.close();
        resolve(replace);
      };
      find(dialog, ".act-replace", HTMLButtonElement).onclick = () => {
        answer(true);
      };
      find(dialog, ".act-keep", HTMLButtonElement).onclick = () => {
        answer(false);
      };
      dialog.oncancel = () => {
        resolve(false);
      };
      dialog.showModal();
    });
  }

  private apply(recipe: Recipe): void {
    const { studio, engine, loader } = this.host;
    this.host.beforeReplace();
    for (const row of studio.saved.rows) {
      const url = studio.runtime.get(row.key)?.url ?? null;
      if (url !== null) URL.revokeObjectURL(url);
      studio.runtime.delete(row.key);
      engine.drop(row.key);
      void deleteSongFile(row.key);
    }
    const rows = recipe.rows.map((row) => ({ ...newRow(), ...row }));
    studio.setRows(rows, recipe.transitions);
    studio.saved = { ...studio.saved, settings: recipe.settings };
    this.host.showSettings(recipe.settings);
    studio.changed(true);
    for (const row of rows) {
      if (row.source === "youtube") void loader.fromYouTube(row.key, row.origin);
      if (row.source === "file") loader.expectFile(row.key, row.origin);
    }
  }
}
