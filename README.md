# Mashup Studio

Make a medley from your songs, cut on the bar, with clean crossfades, right in the browser:
**https://mashup.miitdaga.in**

- Add each song as an audio file (MP3, M4A, WAV, OGG, FLAC), or as a YouTube link when the
  optional local helper is running.
- Tempo, beats, bars and key are detected in the browser. Cuts snap to the nearest bar.
- Auto transitions are crossfades: the outgoing song fades out over two bars while the next one
  rises underneath it. Blend with bass swap, filter sweep, echo out and cut are there too.
- Each part is matched for loudness and the medley is mastered to -14 LUFS with peaks below
  -1 dBFS. Export as a 320 kbps MP3 or a 24 bit WAV.
- Nothing is uploaded: analysis, mixing and encoding run in a Web Worker on your computer.

## YouTube links (optional helper)

Browsers can't download YouTube audio, so a small helper does it on your own computer:

```sh
curl -fsSL https://mashup.miitdaga.in/install.sh | sh   # macOS / Linux
mashup-helper                                          # keep it running while you use the studio
```

On Windows: install uv, ffmpeg and Deno, then
`uv tool install --python 3.12 git+https://github.com/miit-daga/mashup-studio` and run `mashup-helper`.

The helper listens on `127.0.0.1:8765` only and answers only this site.

## Development

The site is a Next.js app (React, TypeScript, Tailwind CSS) on Vercel; the audio engine is plain
TypeScript in a Web Worker. See CONTRIBUTING.md for the layout, commands and quality budgets.

## The example on the home page

The listenable example is a real medley made with this engine from four tracks by Kevin MacLeod
(incompetech.com), licensed under CC BY 4.0: "Funkorama", "Local Forecast - Elevator",
"Monkeys Spinning Monkeys" and "Hustle". To rebuild it, download those four MP3s into a folder and run
`node scripts/build-example.ts <folder>` (needs ffmpeg).

## Credits

Example music by Kevin MacLeod (incompetech.com), CC BY 4.0.
MP3 encoding uses [lamejs](https://github.com/zhuker/lamejs) (LGPL-3.0, via `@breezystack/lamejs`).
Fonts: Geist and Geist Mono (SIL Open Font License, via the `geist` package). Icons: Phosphor (MIT).
Interface components: [Liquid Glass UI](https://liquidglass.onemorethink.dev) by Bilal Abdullah
Gürşen (MIT) and [Magic UI](https://magicui.design) (MIT), copied into `src/components/` with their
licences. Offline support: [Serwist](https://serwist.pages.dev) (MIT).

## License

Copyright (c) 2026 Miit Daga. All rights reserved. The code is public to read, not to reuse: see [LICENSE](LICENSE) for what is allowed. The songs you use keep their own copyright.
