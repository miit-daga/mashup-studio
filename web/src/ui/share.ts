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

export const LINK_CONTENTS = "It holds song names, YouTube links, file names and times; no audio.";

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
      if (this.hasSongs() && !(await this.confirmReplace())) return false;
      this.apply(decoded.recipe);
      return true;
    } finally {
      // A reload must not apply the link again.
      history.replaceState(null, "", location.pathname + location.search);
      this.opening = false;
    }
  }

  private confirmReplace(): Promise<boolean> {
    const dialog = this.dialog;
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
