# Contributing

## Layout

| Path | What it is |
|---|---|
| `web/src/engine/` | The audio engine: analysis, planning, rendering, encoding. Pure TypeScript, no DOM or network, runs in a Web Worker and in Node tests. |
| `web/src/boundary/` | Everything that touches the outside: HTTP, the local helper, audio decoding, browser storage, worker messages. Incoming data is parsed with zod here. |
| `web/src/ui/`, `web/src/landing/`, `web/src/tools/` | The studio page, the landing page and the single-purpose tool pages (`/tools/`). The tool pages use the studio's engine worker. |
| `web/src/sw/` | The service worker (offline cache), built to `static/sw.js`. |
| `static/` | The site Vercel serves. `npm run build` bundles `web/src` into `static/studio/js/`, `static/js/`, `static/tools/js/` and `static/sw.js`. |
| `mashup_helper/` | The optional local helper (`mashup-helper`) that downloads YouTube audio. Python. |

## Commands

```sh
npm ci && uv sync          # install
npm run build              # bundle the site into static/
npx serve static           # or any static server
npm run quality:fast       # seconds: format, lint, types, budgets, tests (also runs before every push)
npm run quality            # everything CI runs
```

## Quality budgets (enforced by `npm run quality`, pre-commit and CI)

Every change must pass `npm run quality` before it is done.

- Functions: cyclomatic < 22, cognitive < 22, Halstead difficulty < 80, ≤ 5 params, nesting ≤ 3,
  ≤ 60 lines. Don't split a cohesive function just to get shorter.
- Files: < 500 lines. Split by responsibility, never by line count.
- Tests: ≥ 70% line and branch coverage project-wide, and ≥ 70% of the lines a change touches;
  CRAP < 25; mutation score ≥ 80% on covered changed code. Every test asserts observable behaviour;
  no branching or loops in a test body.
- Network calls, polling, logging and storage go through the modules named in CONVENTIONS.md.
  Never hand-roll a fetch, a retry loop or a console call elsewhere.
- Zero dead code, zero duplication, zero `any`/`unknown` (TypeScript) and `Any` (Python).
  Exceptions: catch variables, and the raw input of a schema parse in `web/src/boundary/`.
  No type assertions (`as X`) in TypeScript.
- Comments explain why, never what. No commented-out code, no TODOs without an issue link.
- Never loosen a threshold, add a blanket suppression, skip a test, or grow a baseline to get
  green. A genuine exception (an equivalent mutant, a named suppression with a reason) needs review.
- Invariants are listed in INVARIANTS.md. Each one is enforced by a type, a lint rule or a test.
  Do not remove an enforcement.
