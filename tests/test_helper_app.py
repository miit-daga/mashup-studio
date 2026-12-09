import time
from collections.abc import Callable
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from mashup_helper import cli
from mashup_helper.app import JobOut, create_app
from mashup_helper.jobs import JobBoard
from mashup_helper.youtube import DownloadError, VideoInfo
from pydantic import BaseModel

VID = "ends0-xKdQg"
SITE = "https://mashup.miitdaga.in"


class Health(BaseModel):
    name: str
    version: str


class Problem(BaseModel):
    detail: str


def wait_until_finished(board: JobBoard, job_id: str) -> str:
    deadline = time.monotonic() + 5
    job = board.get(job_id)
    while job is not None and job.status == "running" and time.monotonic() < deadline:
        time.sleep(0.01)
        job = board.get(job_id)
    assert job is not None
    return job.status


def make_client(tmp_path: Path, board: JobBoard) -> TestClient:
    return TestClient(create_app(tmp_path, board))


def test_health(tmp_path: Path) -> None:
    health = Health.model_validate_json(make_client(tmp_path, JobBoard()).get("/health").text)
    assert health.name == "mashup-helper"
    assert health.version == "1.0.0"


def test_fetch_rejects_other_links(tmp_path: Path) -> None:
    response = make_client(tmp_path, JobBoard()).post("/fetch", json={"url": "hello"})
    assert response.status_code == 400
    assert "Not a YouTube link" in Problem.model_validate_json(response.text).detail


def test_fetch_runs_a_job_that_finishes(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    info = VideoInfo(id=VID, title="Song", duration=12.5)
    seen: list[Path] = []

    def fake_download(vid: str, folder: Path) -> VideoInfo:
        seen.append(folder)
        assert vid == VID
        return info

    monkeypatch.setattr("mashup_helper.app.download", fake_download)
    board = JobBoard()
    client = make_client(tmp_path, board)
    posted = client.post("/fetch", json={"url": f"https://youtu.be/{VID}"})
    job = JobOut.model_validate_json(posted.text)
    assert job.video == VID
    assert wait_until_finished(board, job.id) == "done"
    finished = JobOut.model_validate_json(client.get(f"/jobs/{job.id}").text)
    assert finished == JobOut(
        id=job.id, video=VID, status="done", error=None, title="Song", duration=12.5
    )
    assert seen == [tmp_path / VID]


def test_failed_job_keeps_the_message() -> None:
    board = JobBoard()

    def failing() -> VideoInfo:
        msg = "Download failed: blocked"
        raise DownloadError(msg)

    job = board.submit(VID, failing)
    assert wait_until_finished(board, job.id) == "error"
    found = board.get(job.id)
    assert found is not None
    assert found.error == "Download failed: blocked"


def test_unknown_job_is_404(tmp_path: Path) -> None:
    assert make_client(tmp_path, JobBoard()).get("/jobs/nope").status_code == 404


@pytest.mark.parametrize(("vid", "status"), [(VID, 404), ("bad", 400)])
def test_audio_errors(tmp_path: Path, vid: str, status: int) -> None:
    assert make_client(tmp_path, JobBoard()).get(f"/audio/{vid}").status_code == status


def test_audio_serves_the_wav(tmp_path: Path) -> None:
    (tmp_path / VID).mkdir()
    _ = (tmp_path / VID / "audio.wav").write_bytes(b"RIFFdata")
    response = make_client(tmp_path, JobBoard()).get(f"/audio/{VID}")
    assert response.content == b"RIFFdata"
    assert response.headers["content-type"] == "audio/wav"


def preflight(tmp_path: Path, origin: str) -> dict[str, str]:
    response = make_client(tmp_path, JobBoard()).options(
        "/fetch",
        headers={
            "Origin": origin,
            "Access-Control-Request-Method": "POST",
            "Access-Control-Request-Private-Network": "true",
        },
    )
    return dict(response.headers)


@pytest.mark.parametrize(
    "origin", [SITE, "https://mashup-studio-git-main-me.vercel.app", "http://127.0.0.1:5173"]
)
def test_cors_allows_the_site_and_local_pages(tmp_path: Path, origin: str) -> None:
    headers = preflight(tmp_path, origin)
    assert headers["access-control-allow-origin"] == origin
    assert headers["access-control-allow-private-network"] == "true"


def test_cors_refuses_other_sites(tmp_path: Path) -> None:
    assert "access-control-allow-origin" not in preflight(tmp_path, "https://evil.example")


def test_cli_serves_on_localhost(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    calls: list[tuple[str, int]] = []

    def fake_run(_app: Callable[..., object], *, host: str, port: int, log_level: str) -> None:
        assert log_level == "warning"
        calls.append((host, port))

    monkeypatch.setattr("uvicorn.run", fake_run)
    cli.main(["--port", "9999", "--cache", str(tmp_path / "c")])
    assert calls == [("127.0.0.1", 9999)]
    assert (tmp_path / "c").is_dir()


def test_default_cache_follows_xdg(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> None:
    monkeypatch.setenv("XDG_CACHE_HOME", str(tmp_path))
    assert cli.default_cache() == tmp_path / "mashup-helper"
