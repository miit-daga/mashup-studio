# Mashup Studio

Paste YouTube links and the start–end part you want from each song. The app downloads the audio as soon as
a link is pasted, finds tempo, beats, bars and key, snaps your cuts to bar lines and joins the songs with
clear crossfades. It then masters the result and exports MP3 + WAV.

## Run

    uv run mashup          # opens http://127.0.0.1:8765

Needs `uv` and `ffmpeg` (Homebrew). For YouTube, yt-dlp also needs a JavaScript runtime (`node` or `deno`) on PATH.

## Transitions

| Type | What it does |
|---|---|
| Crossfade (Auto) | The outgoing song fades out over the chosen bars, ending at its end time; the next song fades in around the hand-over. Both are only audible together while quiet. |
| Blend, bass swap | Long DJ overlap with the bass swapped on the downbeat. Only for instrumental intros/outros with matched tempos. |
| Filter sweep | Outgoing song is high-passed away while the incoming one opens up from a low-pass. |
| Echo out | Last beat of the outgoing song echoes away; the next song starts on its downbeat. |
| Cut | Clean cut on the beat. |

Optional riser (noise build) before any transition. Songs keep their own tempo unless "Match tempos" is on.

## Files

- `cache/<video id>/` downloaded audio + analysis (reused next time)
- `output/` rendered mixes (`.mp3`, 24-bit `.wav`, and a `.json` with the exact plan)
- `output/previews/` transition previews

## Tests

    uv run pytest -q tests

Uses synthetic songs with known tempo/key/downbeats; checks beat alignment through a blend, loudness and peaks.
