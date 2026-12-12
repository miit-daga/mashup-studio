# Contributing

## Layout

The site is a Next.js app (App Router, React, TypeScript, Tailwind CSS v4), deployed by Vercel.

| Path | What it is |
|---|---|
| `src/app/` | Routes. Every URL ends in a slash (`/studio/`, `/tools/bpm-finder/`). Also `robots.ts`, `sitemap.ts`, `manifest.ts`, `not-found.tsx` and the service worker route `serwist/[path]/route.ts`. |
| `src/content/` | Each page's title, description and structured data (JSON-LD), and `metadataFor(page)` for its `metadata` export. The sitemap lists `LISTED_PAGES`. |
| `src/components/glass/` | The site's UI kit: wrappers over Liquid Glass UI with the site's palette, focus ring and sizes. Build pages from these (see below). |
| `src/components/site/` | Site chrome: `SiteShell` (glass nav pill, mobile menu, footer), the warm `Backdrop`, `SkipLink`, `Brand`, the reading-page parts (`DocPage`), `JsonLd`. |
| `src/components/engine/` | `useEngine()`: the page's audio engine, loaded and started on first use. |
| `src/components/liquid-glass/`, `src/components/magicui/` | Third-party components copied in by the shadcn CLI. Not our code: see "Third-party components". |
| `src/engine/` | The audio engine: analysis, planning, rendering, encoding. Pure TypeScript, no DOM or network, runs in a Web Worker (`worker.ts`) and in Node tests. |
| `src/boundary/` | Everything that touches the outside: HTTP, the local helper, audio decoding, browser storage, worker messages (zod-checked), starting the engine worker (`engine-worker.ts`). |
| `src/sw/` | The offline cache: routing rules (`routes.ts`, `plugins.ts`, pure and tested) and the Serwist worker (`sw.ts`), served at `/serwist/sw.js`. |
| `src/lib/` | Plain TypeScript shared by pages: `time.ts` (reading and writing times), `studio/` (the studio's saved state, song loading and waveform drawing, framework-free). |
| `public/` | Files served as they are: images, the example audio, `install.sh`, the IndexNow key, and `sw.js`, which retires the offline cache older visitors still have from before `/serwist/sw.js`. |
| `scripts/` | Node scripts: `typecheck.ts`, `route-budgets.ts`, the example and analysis checks. |
| `mashup_helper/` | The optional local helper (`mashup-helper`) that downloads YouTube audio. Python. |

## Commands

```sh
npm ci && uv sync          # install
npm run dev                # http://localhost:3000 (no service worker in development)
npm run build              # next build
npm run start              # serve the build on port 3000
npm run quality:fast       # format, lint, types, budgets, tests (also runs before every push)
npm run size               # build, then first-load JS per route against .route-budgets.json
npm run quality            # everything CI runs: quality:gates, then mutation
npm run quality:gates      # every gate but mutation testing
npm run mutation           # Stryker on the src/ lines changed since BASE (default origin/main)
```

CI (`.github/workflows/quality.yml`) runs `quality:gates` and `mutation` as two parallel jobs on
every pull request and every push to main. The changed-code gates (diff coverage, mutation
testing, the Python helper's diff coverage and mutation testing) compare against `BASE`: the
target branch for a pull request, the previous tip of main for a push.
Stryker runs in incremental mode: `reports/stryker-incremental.json` keeps earlier results, so only
mutants whose code or tests changed are run again. CI keeps that file in the Actions cache between
runs (a pull request starts from main's); locally it stays in `reports/` (git-ignored).

## The audio engine worker

`scripts/build-worker.mjs` bundles `src/engine/worker.ts` and its imports into one plain script,
`public/engine/worker.js` (git-ignored), before every `npm run build` and `npm run dev`.
`startEngineWorker()` (`src/boundary/engine-worker.ts`) starts it as
`new Worker("/engine/worker.js?v=<build>")`; `ENGINE_BUILD` (next.config.ts) changes with every
deploy. Don't switch back to the bundler's `new Worker(new URL(...))` worker: Turbopack's worker
reads its settings from its URL's `#fragment`, which a response from the offline cache loses, and
its bootstrap file was missing on Vercel; songs then stayed at "Decoding 0%". The offline cache
precaches `public/engine/worker.js` and ignores the `v` parameter when matching. If the worker
never starts, `EngineClient` rejects every request with a reload hint. `npm run size` checks the
engine file exists and is never part of a page's first load.
`EngineClient` takes the worker instance: `new EngineClient(startEngineWorker())`. Pages use
`LazyEngine` (`src/boundary/lazy-engine.ts`, through `useEngine()` in React): the same calls, but
the client, its zod message schemas and the worker load on the first call. Call it from event
handlers or effects.

## The UI kit (`src/components/glass/`)

Pages use these wrappers, never `src/components/liquid-glass/` directly (dependency-cruiser
rule `glass-through-wrappers`). Import each from its own file (`@/components/glass/button`,
`@/components/glass/surface`, ...): there is no barrel, so a page only loads what it uses. Each
takes `className` for layout.

| Component | Use |
|---|---|
| `Surface` | A glass panel: cards, panels, the nav pill. `live` when something moves behind it. Server-rendered as a frosted CSS panel; the glass loads after the page is interactive. |
| `Button` | Actions. `variant="primary"` (cream, one per view) or `"glass"`; `size="md"` (48 px) or `"sm"` (40 px). A Promise from `onClick` keeps it pending. |
| `ButtonLink` | A link styled as a button (`href`, same `variant`/`size`). `download="name.mp3"` makes it a plain `<a download>` for `blob:` URLs. No glass code in the first load. |
| `Dialog`, `DialogContent`, `DialogTitle`, `DialogDescription`, `DialogFooter`, `DialogAction` | Modal dialogs. Control with `open`/`onOpenChange`. `DialogAction primary` is the main answer; Cancel is a plain `DialogAction`. |
| `Toaster`, `notify({ title, description?, kind? })` (`toast.tsx`) | Toasts. Mount `<Toaster />` in the layouts that need it (the studio), never the root layout; it loads after the page is interactive. Errors stay until dismissed. |
| `Accordion` | Questions and answers: `items={[{ value, title, content }]}`. Closed answers stay in the page for search and find-in-page. |
| `Select`, `TextField`, `Toggle` (`fields.tsx`) | Form controls; each takes a required visible `label`. `TextField` is 48 px by default (`size="md"` for 40 px). |

`Button`, `Dialog`, `Accordion` and the form controls carry the glass kit into the page's
first load (about 60 kB gzip, plus about 70 kB for text fields and switches). On pages that only
link somewhere (the landing page, the reading pages) use `Surface` and `ButtonLink` only.

Motion: hover styles only on hover-capable pointers (Tailwind's `hover:`), transitions name their
properties, and anything that moves checks `prefers-reduced-motion` (`useReducedMotion()` in
`src/components/site/use-reduced-motion.ts`, or a CSS media query). Landing sections fade in once
with `Reveal` (CSS only).

Every page but the studio renders inside `<SiteShell>` and brings its own `<main id="main">`
with room for the fixed nav (about `pt-24`). Metadata: `export const metadata = metadataFor(page)`
and `<JsonLd blocks={page.jsonLd} />`.

Design tokens are Tailwind classes from `src/app/globals.css`: colours `ground`, `surface`,
`surface-2`, `line`, `line-strong`, `fg`, `muted`, `faint`, `accent` (amber: playing, progress and
focus only), `danger`, `studio-*`; type roles `text-hero`, `text-heading-2/3/5`, `text-lead`,
`text-title-2/3/4`, `text-body-3/6`, `text-button-md/sm`, `text-caption-2`, `text-studio`, and the
`readout` and `prose-link` utilities; radii `rounded-pill`, `rounded-card`, `rounded-control`.

## Third-party components

`src/components/liquid-glass/` (Liquid Glass UI, MIT, Bilal Abdullah Gürşen) and
`src/components/magicui/` (Magic UI, MIT) are installed by the shadcn CLI and keep their licence
files. They are not edited: to update one, run its install command again
(`npx shadcn@4.24.1 add https://liquidglass.onemorethink.dev/r/liquid-glass.json`,
`npx shadcn@latest add @magicui/<name>`) and review the diff. Change their look through props and
classes, in a wrapper.

They are outside our gates: ESLint, Biome, stylelint, jscpd, knip, the line, comment and
suppression budgets, complexity, coverage, type coverage and mutation testing skip them. They are
written for plain `strict` TypeScript: `next build` checks them with `tsconfig.build.json`, and
`npm run typecheck` holds our code to `tsconfig.json`'s stricter settings and does not count their
findings. Their dependencies (`@ui-sdk/*` pinned to the version the registry names, `motion`, `cn`)
are listed in knip's `ignoreDependencies`.

## Quality budgets (enforced by `npm run quality`, pre-commit and CI)

Every change must pass `npm run quality` before it is done.

- Functions (components included): cyclomatic < 22, cognitive < 22, Halstead difficulty < 80,
  ≤ 5 params, nesting ≤ 3, ≤ 60 lines. Don't split a cohesive function just to get shorter.
- Files: < 500 lines. Split by responsibility, never by line count.
- First-load JavaScript per route (gzip): the limits in `.route-budgets.json`. About 133 kB of
  every page is the React and Next.js runtime. Keep pages server components; client code only
  for interactive islands.
- Tests: ≥ 70% line and branch coverage project-wide, and ≥ 70% of the lines a change touches;
  CRAP < 25; mutation score ≥ 80% on covered changed code. Every test asserts observable behaviour;
  no branching or loops in a test body. Components are tested with Testing Library in happy-dom.
- Network calls, polling, logging and storage go through the modules named in CONVENTIONS.md.
  Never hand-roll a fetch, a retry loop or a console call elsewhere.
- Zero dead code, zero duplication, zero `any`/`unknown` (TypeScript) and `Any` (Python).
  Exceptions: catch variables, and the raw input of a schema parse in `src/boundary/`.
  No type assertions (`as X`) in TypeScript.
- Comments explain why, never what. No commented-out code, no TODOs without an issue link.
- Never loosen a threshold, add a blanket suppression, skip a test, or grow a baseline to get
  green. A genuine exception (an equivalent mutant, a named suppression with a reason) needs review.
- Invariants are listed in INVARIANTS.md. Each one is enforced by a type, a lint rule or a test.
  Do not remove an enforcement.
