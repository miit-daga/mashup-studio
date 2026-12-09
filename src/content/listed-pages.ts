import { home, studio } from "./app-pages";
import { helper, privacy, terms } from "./doc-pages";
import type { PageData } from "./page-data";
import { audioCutter, bpmFinder, joinSongs, keyFinder, tools } from "./tool-pages";

/** Every page search engines should list, in sitemap order. */
export const LISTED_PAGES: readonly PageData[] = [
  home,
  studio,
  tools,
  bpmFinder,
  keyFinder,
  audioCutter,
  joinSongs,
  helper,
  privacy,
  terms,
];

/** When the listed pages last changed; bump it when their content changes. */
export const LAST_MODIFIED = "2026-12-09";
