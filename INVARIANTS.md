# Invariants

| Rule | Why | Enforced by |
|---|---|---|
| The audio engine (`web/src/engine/` except `worker.ts`) never imports DOM, network or storage code | It must run unchanged in a Web Worker and in Node tests | dependency-cruiser rule `engine-is-pure` |
| Song audio never leaves the visitor's computer | Privacy promise on the site | No upload endpoint exists; the only network calls are in `boundary/http.ts` (same-site data and `127.0.0.1` helper) |
| The helper only answers the official site, its Vercel previews and local pages | Other websites must not be able to drive downloads on a visitor's machine | `ALLOWED_ORIGIN_REGEX` in `mashup_helper/app.py`; tests `test_cors_*` |
| The helper only listens on 127.0.0.1 | Not reachable from the network | `cli.main` passes `host="127.0.0.1"`; test `test_cli_serves_on_localhost` |
| yt-dlp and ffmpeg run with argv lists built from fixed parts and a validated 11-character video id | No shell injection | `video_id` regex, `run_command` without a shell; tests `test_*_command_is_exact` |
| Auto transitions are plain crossfades: the outgoing song is quiet before the incoming one is loud | Long vocal overlaps and echo tails sounded garbled to listeners | planner tests on fade depth and overlap |
| The master never peaks above -1 dBFS | Prevents clipping in MP3 encoding | limiter tests |
| Stretching never drifts: beats stay within ±5 ms of their ideal positions over 60 s | Beat alignment through blends | stretch tests |
