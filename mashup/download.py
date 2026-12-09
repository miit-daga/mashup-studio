"""Download YouTube audio with yt-dlp and convert it to a 44.1 kHz stereo WAV."""

from __future__ import annotations

import json
import re
import shutil
import subprocess
from collections.abc import Callable
from pathlib import Path

import yt_dlp

from .config import CACHE_DIR, SR

_ID_PATTERNS = [
    r"(?:v=|/shorts/|youtu\.be/|/embed/|/live/)([A-Za-z0-9_-]{11})",
    r"^([A-Za-z0-9_-]{11})$",
]


def video_id(url: str) -> str:
    """Extract the 11-character YouTube id from any common URL form."""
    url = url.strip()
    for pat in _ID_PATTERNS:
        m = re.search(pat, url)
        if m:
            return m.group(1)
    raise ValueError(f"Not a recognisable YouTube link: {url!r}")


def song_dir(vid: str) -> Path:
    d = CACHE_DIR / vid
    d.mkdir(parents=True, exist_ok=True)
    return d


def wav_path(vid: str) -> Path:
    return song_dir(vid) / "audio.wav"


def meta_path(vid: str) -> Path:
    return song_dir(vid) / "meta.json"


def _js_runtimes() -> dict:
    # yt-dlp needs a JS runtime for YouTube; it only enables deno by default.
    runtimes = {}
    for name in ("deno", "node", "bun"):
        if shutil.which(name):
            runtimes[name] = {}
    return runtimes


def download(url: str, progress: Callable[[float, str], None] | None = None) -> dict:
    """Download (or reuse cached) audio for a YouTube URL. Returns metadata."""
    vid = video_id(url)
    wav = wav_path(vid)
    mp = meta_path(vid)
    if wav.exists() and mp.exists():
        return json.loads(mp.read_text())

    d = song_dir(vid)
    for old in d.glob("source.*"):
        old.unlink()

    def hook(info: dict) -> None:
        if progress and info.get("status") == "downloading":
            total = info.get("total_bytes") or info.get("total_bytes_estimate") or 0
            done = info.get("downloaded_bytes") or 0
            if total:
                progress(done / total, "downloading")

    opts = {
        "format": "bestaudio/best",
        "outtmpl": str(d / "source.%(ext)s"),
        "noplaylist": True,
        "quiet": True,
        "no_warnings": True,
        "noprogress": True,
        "progress_hooks": [hook],
    }
    runtimes = _js_runtimes()
    if runtimes:
        opts["js_runtimes"] = runtimes
    with yt_dlp.YoutubeDL(opts) as ydl:
        info = ydl.extract_info(f"https://www.youtube.com/watch?v={vid}", download=True)

    sources = list(d.glob("source.*"))
    if not sources:
        raise RuntimeError("yt-dlp finished but no audio file was written")
    if progress:
        progress(1.0, "converting")
    subprocess.run(
        ["ffmpeg", "-y", "-v", "error", "-i", str(sources[0]),
         "-vn", "-ac", "2", "-ar", str(SR), "-c:a", "pcm_s16le", str(wav)],
        check=True,
    )
    for s in sources:
        s.unlink()

    meta = {
        "id": vid,
        "title": info.get("title") or vid,
        "uploader": info.get("uploader") or "",
        "duration": float(info.get("duration") or 0),
        "url": f"https://www.youtube.com/watch?v={vid}",
    }
    mp.write_text(json.dumps(meta, indent=2))
    return meta
