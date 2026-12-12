import {
  decodeRecipe,
  encodeRecipe,
  type Recipe,
  recipeOf,
  recipePayload,
  shareUrl,
} from "@/boundary/recipe";
import { deleteSongFile } from "@/boundary/store";
import type { Loader } from "@/lib/studio/loader";
import { newRow } from "@/lib/studio/model";
import type { StudioHost } from "./host";

/**
 * "Share" copies a link holding the medley's recipe; opening such a link loads the recipe,
 * after asking when it would replace songs already in the studio or start YouTube downloads.
 */

export const LINK_CONTENTS = "It holds song names, YouTube links, file names and times; no audio.";

/** What opening a shared link would do, for the question before it does. */
export interface ShareQuestion {
  /** It replaces songs already in the studio. */
  readonly replacing: boolean;
  /** How many YouTube songs the helper would download. */
  readonly youtube: number;
}

export class ShareFlow {
  /** The link to copy by hand after the clipboard refused it; null while the panel is closed. */
  manualLink: string | null = null;
  /** The question about a shared link waiting for an answer, or null. */
  question: ShareQuestion | null = null;
  private answer: ((open: boolean) => void) | null = null;
  private opening = false;

  constructor(
    private readonly host: StudioHost,
    private readonly loader: Loader,
  ) {}

  private hasSongs(): boolean {
    return this.host.studio.saved.rows.some((row) => row.source !== null);
  }

  async share(): Promise<void> {
    if (!this.hasSongs()) {
      this.host.toast({ title: "Add a song before sharing." });
      return;
    }
    const url = shareUrl(location.origin, await encodeRecipe(recipeOf(this.host.studio.saved)));
    try {
      await navigator.clipboard.writeText(url);
      this.manualLink = null;
      this.host.toast({ title: "Link copied.", description: LINK_CONTENTS, kind: "success" });
    } catch {
      this.manualLink = url;
    }
    this.host.emit();
  }

  closePanel(): void {
    this.manualLink = null;
    this.host.emit();
  }

  /** The answer to the open question: true opens the shared medley. Later answers are ignored. */
  respond(open: boolean): void {
    const answer = this.answer;
    this.answer = null;
    this.question = null;
    answer?.(open);
    this.host.emit();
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
        this.host.toast({ title: decoded.error, kind: "error" });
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
    this.question = { replacing, youtube };
    return new Promise((resolve) => {
      this.answer = resolve;
      this.host.emit();
    });
  }

  private apply(recipe: Recipe): void {
    const { studio, engine } = this.host;
    this.host.stopAll();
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
    studio.changed(true);
    for (const row of rows) {
      if (row.source === "youtube") void this.loader.fromYouTube(row.key, row.origin);
      if (row.source === "file") this.loader.expectFile(row.key, row.origin);
    }
  }
}

/** The question's text, as one paragraph. */
export function questionText(question: ShareQuestion): string {
  const lines: string[] = [];
  if (question.replacing) {
    lines.push("It replaces the songs in your studio. Their audio is removed from this browser.");
  }
  if (question.youtube === 1) {
    lines.push("It has 1 YouTube song. The helper on your computer downloads it when you open it.");
  } else if (question.youtube > 1) {
    lines.push(
      `It has ${String(question.youtube)} YouTube songs. The helper on your computer downloads them when you open it.`,
    );
  }
  return lines.join(" ");
}
