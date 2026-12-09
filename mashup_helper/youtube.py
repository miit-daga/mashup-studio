"""YouTube links: id parsing, download through the yt-dlp command, conversion to WAV."""

import json
import re
import shutil
import subprocess
import sys
from pathlib import Path
from typing import ClassVar

from pydantic import BaseModel, ConfigDict, Field

_ID_PATTERNS = (
    re.compile(r"(?:v=|/shorts/|youtu\.be/|/embed/|/live/)([A-Za-z0-9_-]{11})"),
    re.compile(r"^([A-Za-z0-9_-]{11})$"),
)
SAMPLE_RATE = 44100


class NotAYouTubeLinkError(ValueError):
    """The text does not contain an 11-character YouTube video id."""


class DownloadError(RuntimeError):
    """yt-dlp or ffmpeg failed; the message is safe to show to the user."""


class VideoInfo(BaseModel):
    """The fields of yt-dlp's JSON output that the app uses."""

    model_config: ClassVar[ConfigDict] = ConfigDict(frozen=True, extra="ignore")
    id: str
    title: str
    duration: float = Field(default=0.0, ge=0)


def video_id(url: str) -> str:
    """Return the video id from any common YouTube URL form, or raise NotAYouTubeLinkError."""
    text = url.strip()
    for pattern in _ID_PATTERNS:
        match = pattern.search(text)
        if match:
            return match.group(1)
    msg = f"Not a YouTube link: {text[:80]}"
    raise NotAYouTubeLinkError(msg)


def js_runtime_args() -> list[str]:
    """yt-dlp needs a JavaScript runtime for YouTube and only enables deno by default."""
    return [
        arg
        for name in ("deno", "node", "bun")
        if shutil.which(name)
        for arg in ("--js-runtimes", name)
    ]


def yt_dlp_command(vid: str, folder: Path) -> list[str]:
    """Command line that downloads the best audio for `vid` into `folder` and prints its info."""
    return [
        sys.executable,
        "-m",
        "yt_dlp",
        "--format",
        "bestaudio/best",
        "--no-playlist",
        "--no-simulate",
        "--dump-json",
        "--quiet",
        "--no-warnings",
        *js_runtime_args(),
        "--output",
        str(folder / "source.%(ext)s"),
        f"https://www.youtube.com/watch?v={vid}",
    ]


def ffmpeg_command(source: Path, target: Path) -> list[str]:
    """Command line that converts `source` to 16-bit stereo WAV at the app's sample rate."""
    return [
        "ffmpeg", "-y", "-v", "error", "-i", str(source),
        "-vn", "-ac", "2", "-ar", str(SAMPLE_RATE), "-c:a", "pcm_s16le", str(target),
    ]  # fmt: skip


def parse_info(raw: str) -> VideoInfo:
    """Parse yt-dlp's --dump-json output (one JSON object per line; the last line wins)."""
    lines = [line for line in raw.splitlines() if line.strip()]
    if not lines:
        msg = "YouTube returned no information for this video."
        raise DownloadError(msg)
    return VideoInfo.model_validate_json(lines[-1])


def run_command(command: list[str]) -> str:
    result = subprocess.run(command, capture_output=True, text=True, check=False)  # noqa: S603 -- argv list built from fixed parts and a validated video id
    if result.returncode != 0:
        detail = (result.stderr.strip().splitlines() or ["no error output"])[-1]
        msg = f"Download failed: {detail[:300]}"
        raise DownloadError(msg)
    return result.stdout


def download(vid: str, folder: Path) -> VideoInfo:
    """Download `vid` into `folder` as audio.wav and info.json; reuse them when present."""
    wav = folder / "audio.wav"
    info_file = folder / "info.json"
    if wav.exists() and info_file.exists():
        return VideoInfo.model_validate_json(info_file.read_text())
    folder.mkdir(parents=True, exist_ok=True)
    info = parse_info(run_command(yt_dlp_command(vid, folder)))
    sources = sorted(folder.glob("source.*"))
    if not sources:
        msg = "yt-dlp finished but wrote no audio file."
        raise DownloadError(msg)
    _ = run_command(ffmpeg_command(sources[0], wav))
    for source in sources:
        source.unlink()
    _ = info_file.write_text(json.dumps(info.model_dump()))
    return info
