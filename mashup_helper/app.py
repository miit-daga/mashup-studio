"""HTTP API the web app calls on this computer: health, fetch a YouTube song, serve its audio."""

from pathlib import Path
from typing import ClassVar, override

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from pydantic import BaseModel, ConfigDict
from starlette.middleware.base import BaseHTTPMiddleware, RequestResponseEndpoint
from starlette.requests import Request
from starlette.responses import Response

from mashup_helper.jobs import Job, JobBoard
from mashup_helper.youtube import NotAYouTubeLinkError, download, video_id

VERSION = "1.0.0"
# The public site, its preview deployments, and pages served from this computer.
ALLOWED_ORIGIN_REGEX = (
    r"https://mashup\.miitdaga\.in"
    r"|https://mashup-studio(-[a-z0-9-]+)?\.vercel\.app"
    r"|http://(localhost|127\.0\.0\.1)(:\d+)?"
)


class FetchRequest(BaseModel):
    """Body of POST /fetch."""

    model_config: ClassVar[ConfigDict] = ConfigDict(frozen=True, extra="forbid")
    url: str


class JobOut(BaseModel):
    """A job as the web app sees it."""

    model_config: ClassVar[ConfigDict] = ConfigDict(frozen=True)
    id: str
    video: str
    status: str
    error: str | None
    title: str | None
    duration: float | None


def job_out(job: Job) -> JobOut:
    """Flatten a job for JSON."""
    return JobOut(
        id=job.id,
        video=job.video,
        status=job.status,
        error=job.error,
        title=job.info.title if job.info else None,
        duration=job.info.duration if job.info else None,
    )


class PrivateNetworkAccess(BaseHTTPMiddleware):
    """Answer Chrome's Private Network Access preflight so the public site may call localhost."""

    @override
    async def dispatch(self, request: Request, call_next: RequestResponseEndpoint) -> Response:
        """Add the opt-in header to every response."""
        response = await call_next(request)
        response.headers["Access-Control-Allow-Private-Network"] = "true"
        return response


def create_app(cache: Path, board: JobBoard | None = None) -> FastAPI:
    """Build the API around a cache folder (one subfolder per video id)."""
    jobs = board or JobBoard()
    app = FastAPI(title="Mashup Studio helper", version=VERSION, docs_url=None, redoc_url=None)
    app.add_middleware(
        CORSMiddleware,
        allow_origin_regex=ALLOWED_ORIGIN_REGEX,
        allow_methods=["GET", "POST"],
        allow_headers=["Content-Type"],
    )
    # Added last so it is outermost and also wraps the preflight answer CORSMiddleware returns.
    app.add_middleware(PrivateNetworkAccess)

    @app.get("/health")
    def health() -> dict[str, str]:
        return {"name": "mashup-helper", "version": VERSION}

    @app.post("/fetch")
    def fetch(body: FetchRequest) -> JobOut:
        try:
            vid = video_id(body.url)
        except NotAYouTubeLinkError as error:
            raise HTTPException(status_code=400, detail=str(error)) from error
        return job_out(jobs.submit(vid, lambda: download(vid, cache / vid)))

    @app.get("/jobs/{job_id}")
    def job(job_id: str) -> JobOut:
        found = jobs.get(job_id)
        if found is None:
            raise HTTPException(status_code=404, detail="Unknown job")
        return job_out(found)

    @app.get("/audio/{vid}")
    def audio(vid: str) -> FileResponse:
        try:
            clean = video_id(vid)
        except NotAYouTubeLinkError as error:
            raise HTTPException(status_code=400, detail=str(error)) from error
        wav = cache / clean / "audio.wav"
        if not wav.exists():
            raise HTTPException(status_code=404, detail="Not downloaded yet")
        return FileResponse(wav, media_type="audio/wav")

    return app
