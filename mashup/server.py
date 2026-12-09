"""FastAPI app: JSON API + static frontend."""

from __future__ import annotations

import json

import uvicorn
from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

from . import jobs
from .analyze import analyze
from .config import OUTPUT_DIR, STATIC_DIR
from .download import download, meta_path, video_id, wav_path
from .planner import make_plan
from .render import load_inputs, preview_window, render

app = FastAPI(title="Mashup Studio")


class AnalyzeReq(BaseModel):
    urls: list[str]


class ProjectReq(BaseModel):
    project: dict
    index: int | None = None


def _song_payload(vid: str) -> dict:
    meta = json.loads(meta_path(vid).read_text())
    return {"meta": meta, "analysis": analyze(vid)}


@app.post("/api/analyze")
def api_analyze(req: AnalyzeReq) -> dict:
    urls = [u.strip() for u in req.urls if u.strip()]
    if not urls:
        raise HTTPException(400, "Paste at least one YouTube link")
    try:
        ids = [video_id(u) for u in urls]
    except ValueError as e:
        raise HTTPException(400, str(e)) from e

    def work(progress):
        out = {}
        unique = list(dict.fromkeys(ids))
        for k, (vid, url) in enumerate(zip(unique, [urls[ids.index(v)] for v in unique])):
            base = k / len(unique)
            step = 1 / len(unique)
            progress(base, f"Downloading song {k + 1}/{len(unique)}")
            download(url, lambda p, m: progress(base + step * 0.6 * p, f"{m.capitalize()} song {k + 1}/{len(unique)}"))
            progress(base + step * 0.65, f"Analyzing song {k + 1}/{len(unique)} (beats, key, loudness)")
            out[vid] = _song_payload(vid)
        return {"songs": out, "ids": ids}

    return {"job": jobs.submit("analyze", work)}


@app.post("/api/reanalyze/{vid}")
def api_reanalyze(vid: str) -> dict:
    if not wav_path(vid).exists():
        raise HTTPException(404, "Song not downloaded")
    analyze(vid, force=True)
    return _song_payload(vid)


@app.post("/api/plan")
def api_plan(req: ProjectReq) -> dict:
    try:
        analyses, metas = load_inputs(req.project)
        return make_plan(req.project, analyses, metas)
    except (ValueError, KeyError) as e:
        raise HTTPException(400, str(e)) from e


@app.post("/api/render")
def api_render(req: ProjectReq) -> dict:
    project = req.project
    return {"job": jobs.submit("render", lambda p: render(project, p))}


@app.post("/api/preview")
def api_preview(req: ProjectReq) -> dict:
    project, index = req.project, req.index or 0

    def work(progress):
        analyses, metas = load_inputs(project)
        plan = make_plan(project, analyses, metas)
        if not 0 <= index < len(plan["transitions"]):
            raise ValueError("No such transition")
        return render(project, progress, window=preview_window(plan, index), name=f"transition_{index + 1}")

    return {"job": jobs.submit("preview", work)}


@app.get("/api/jobs/{jid}")
def api_job(jid: str) -> dict:
    job = jobs.get(jid)
    if not job:
        raise HTTPException(404, "Unknown job")
    return job


@app.get("/api/audio/{vid}")
def api_audio(vid: str) -> FileResponse:
    p = wav_path(video_id(vid))
    if not p.exists():
        raise HTTPException(404, "Not downloaded")
    return FileResponse(p, media_type="audio/wav")


app.mount("/output", StaticFiles(directory=OUTPUT_DIR), name="output")
app.mount("/", StaticFiles(directory=STATIC_DIR, html=True), name="static")


def main() -> None:
    import webbrowser
    import threading

    port = 8765
    threading.Timer(1.2, lambda: webbrowser.open(f"http://127.0.0.1:{port}")).start()
    uvicorn.run(app, host="127.0.0.1", port=port, log_level="warning")


if __name__ == "__main__":
    main()
