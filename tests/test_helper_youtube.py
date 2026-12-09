import json
import subprocess
import sys
from pathlib import Path
from typing import final

import pytest
from mashup_helper import youtube
from mashup_helper.youtube import DownloadError, NotAYouTubeLinkError, VideoInfo

VID = "ends0-xKdQg"
TITLE = "Azeem-O-Shaan Shahenshah"
EXPECTED = VideoInfo(id=VID, title=TITLE, duration=354.0)
INFO_LINE = json.dumps({"id": VID, "title": TITLE, "duration": 354.0, "extra": 1})


@pytest.mark.parametrize(
    "url",
    [
        f"https://www.youtube.com/watch?v={VID}",
        f"https://youtu.be/{VID}",
        f"https://youtube.com/shorts/{VID}?feature=share",
        f"https://www.youtube.com/embed/{VID}",
        f"  {VID}  ",
    ],
)
def test_video_id_accepts_common_forms(url: str) -> None:
    assert youtube.video_id(url) == VID


@pytest.mark.parametrize("url", ["", "hello", "https://example.com/watch?v=short"])
def test_video_id_rejects_other_text(url: str) -> None:
    with pytest.raises(NotAYouTubeLinkError, match="Not a YouTube link"):
        _ = youtube.video_id(url)


def only_node(name: str) -> str | None:
    return "/usr/bin/node" if name == "node" else None


def nothing_installed(_name: str) -> None:
    return None


def test_js_runtime_args_lists_installed_runtimes(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr("shutil.which", only_node)
    assert youtube.js_runtime_args() == ["--js-runtimes", "node"]


def test_yt_dlp_command_targets_the_video(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr("shutil.which", nothing_installed)
    command = youtube.yt_dlp_command(VID, tmp_path)
    assert command[1:3] == ["-m", "yt_dlp"]
    assert command[-1] == f"https://www.youtube.com/watch?v={VID}"
    assert command[command.index("--output") + 1] == str(tmp_path / "source.%(ext)s")
    assert "--dump-json" in command
    assert "--no-simulate" in command


def test_ffmpeg_command_writes_stereo_44k_wav(tmp_path: Path) -> None:
    command = youtube.ffmpeg_command(tmp_path / "a.webm", tmp_path / "b.wav")
    assert command[-1] == str(tmp_path / "b.wav")
    assert command[command.index("-ar") + 1] == "44100"
    assert command[command.index("-ac") + 1] == "2"
    assert command[command.index("-c:a") + 1] == "pcm_s16le"


def test_parse_info_uses_the_last_json_line() -> None:
    raw = json.dumps({"id": "x" * 11, "title": "old"}) + "\n\n" + INFO_LINE + "\n"
    assert youtube.parse_info(raw) == EXPECTED


def test_parse_info_rejects_empty_output() -> None:
    with pytest.raises(DownloadError, match="no information"):
        _ = youtube.parse_info("  \n")


@final
class FakeRun:
    """Stands in for subprocess.run: yt-dlp writes a source file, ffmpeg writes the WAV."""

    def __init__(self, *, write_source: bool = True, fail: str = "") -> None:
        self.calls: list[list[str]] = []
        self.write_source = write_source
        self.fail = fail

    def __call__(self, command: list[str], **_options: object) -> subprocess.CompletedProcess[str]:
        self.calls.append(command)
        if self.fail:
            return subprocess.CompletedProcess(command, 1, "", f"warning\n{self.fail}\n")
        if "yt_dlp" in command:
            folder = Path(command[command.index("--output") + 1]).parent
            if self.write_source:
                _ = (folder / "source.webm").write_bytes(b"audio")
            return subprocess.CompletedProcess(command, 0, INFO_LINE + "\n", "")
        _ = Path(command[-1]).write_bytes(b"RIFF")
        return subprocess.CompletedProcess(command, 0, "", "")


def test_download_converts_and_caches(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    fake = FakeRun()
    monkeypatch.setattr("subprocess.run", fake)
    folder = tmp_path / VID
    first = youtube.download(VID, folder)
    second = youtube.download(VID, folder)
    assert first == second == EXPECTED
    assert len(fake.calls) == 2
    assert (folder / "audio.wav").read_bytes() == b"RIFF"
    assert not list(folder.glob("source.*"))


def test_download_reports_missing_source(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr("subprocess.run", FakeRun(write_source=False))
    with pytest.raises(DownloadError, match="no audio file"):
        _ = youtube.download(VID, tmp_path / VID)


def test_download_reports_the_last_error_line(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr("subprocess.run", FakeRun(fail="ERROR: Sign in to confirm"))
    with pytest.raises(DownloadError, match=r"^Download failed: ERROR: Sign in to confirm$"):
        _ = youtube.download(VID, tmp_path / VID)


def every_runtime(name: str) -> str:
    return f"/usr/bin/{name}"


def test_js_runtime_args_keeps_a_fixed_order(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr("shutil.which", every_runtime)
    assert youtube.js_runtime_args() == [
        "--js-runtimes", "deno", "--js-runtimes", "node", "--js-runtimes", "bun",
    ]  # fmt: skip


def test_yt_dlp_command_is_exact(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr("shutil.which", nothing_installed)
    assert youtube.yt_dlp_command(VID, tmp_path) == [
        sys.executable, "-m", "yt_dlp", "--format", "bestaudio/best", "--no-playlist",
        "--no-simulate", "--dump-json", "--quiet", "--no-warnings",
        "--output", str(tmp_path / "source.%(ext)s"), f"https://www.youtube.com/watch?v={VID}",
    ]  # fmt: skip


def test_ffmpeg_command_is_exact(tmp_path: Path) -> None:
    assert youtube.ffmpeg_command(tmp_path / "a.webm", tmp_path / "b.wav") == [
        "ffmpeg", "-y", "-v", "error", "-i", str(tmp_path / "a.webm"),
        "-vn", "-ac", "2", "-ar", "44100", "-c:a", "pcm_s16le", str(tmp_path / "b.wav"),
    ]  # fmt: skip


def test_video_id_error_shows_at_most_80_characters() -> None:
    with pytest.raises(NotAYouTubeLinkError) as caught:
        _ = youtube.video_id("y" * 200)
    assert str(caught.value) == "Not a YouTube link: " + "y" * 80


def python_command(code: str) -> list[str]:
    return [sys.executable, "-c", code]


def test_run_returns_captured_text() -> None:
    assert youtube.run_command(python_command("print('hello')")) == "hello\n"


@pytest.mark.parametrize(
    ("stderr", "message"),
    [
        ("first\\nsecond\\nlast\\n", "Download failed: last"),
        ("", "Download failed: no error output"),
        ("x" * 400, "Download failed: " + "x" * 300),
    ],
)
def test_run_reports_the_last_stderr_line(stderr: str, message: str) -> None:
    code = f"import sys; sys.stderr.write('{stderr}'); sys.exit(3)"
    with pytest.raises(DownloadError) as caught:
        _ = youtube.run_command(python_command(code))
    assert str(caught.value) == message


def test_download_writes_exactly_the_wav_and_info(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr("subprocess.run", FakeRun())
    folder = tmp_path / VID
    _ = youtube.download(VID, folder)
    assert sorted(path.name for path in folder.iterdir()) == ["audio.wav", "info.json"]
    assert VideoInfo.model_validate_json((folder / "info.json").read_text()) == EXPECTED
