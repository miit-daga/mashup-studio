# Conventions

One sanctioned way for each cross-cutting concern. ESLint and ruff enforce them.

| Concern | Use | Enforced by |
|---|---|---|
| HTTP from the browser | `src/boundary/http.ts` (`getJson`, `getBytes`; every call has a timeout and parses JSON with a zod schema) | ESLint `no-restricted-globals` / `no-restricted-properties` on `fetch` |
| Waiting for a job | `src/boundary/poll.ts` (`pollUntil`) | ESLint `no-restricted-syntax`: no `setTimeout` inside a loop |
| Reporting errors | `src/boundary/log.ts` (`reportError`); user-facing messages go to the page (`toast`, inline notes) | ESLint `no-console` |
| Untrusted data (network, storage, worker messages) | a zod schema in `src/boundary/` | ESLint bans `unknown` and type assertions outside boundary parse parameters |
| Browser storage | `src/boundary/store.ts` (song files, IndexedDB) and `saved-state.ts` (settings, localStorage) | review |
| Interface surfaces, buttons, dialogs, toasts, fields | the wrappers in `src/components/glass/` (see CONTRIBUTING.md) | dependency-cruiser `glass-through-wrappers` |
| Page metadata and structured data | `metadataFor(page)` and `<JsonLd>` with the page's data in `src/content/` | review; tests in `src/app/site-files.test.ts` |
| Starting the audio engine | `startEngineWorker()` / `useEngine()` | review |
| Helper: running yt-dlp and ffmpeg | `mashup_helper/youtube.py` (`run_command`, argv lists only) | ruff `S603`/`S607`, `TID251` bans HTTP clients and `logging.getLogger` |
| Helper: errors | raise `DownloadError` / `NotAYouTubeLinkError`; the API turns them into JSON errors | basedpyright, tests |
