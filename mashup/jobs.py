"""Tiny background-job runner so long work (download, render) never blocks the UI."""

from __future__ import annotations

import threading
import traceback
import uuid
from collections.abc import Callable
from concurrent.futures import ThreadPoolExecutor

_pool = ThreadPoolExecutor(max_workers=2)
_jobs: dict[str, dict] = {}
_lock = threading.Lock()


def submit(kind: str, fn: Callable[[Callable[[float, str], None]], object]) -> str:
    jid = uuid.uuid4().hex[:12]
    with _lock:
        _jobs[jid] = {"id": jid, "kind": kind, "status": "running", "progress": 0.0,
                      "message": "Starting", "result": None, "error": None}

    def progress(p: float, msg: str) -> None:
        with _lock:
            _jobs[jid]["progress"] = round(max(0.0, min(1.0, p)), 3)
            _jobs[jid]["message"] = msg

    def run() -> None:
        try:
            result = fn(progress)
            with _lock:
                _jobs[jid].update(status="done", progress=1.0, message="Done", result=result)
        except Exception as e:  # report every failure to the UI
            traceback.print_exc()
            with _lock:
                _jobs[jid].update(status="error", error=str(e) or e.__class__.__name__)

    _pool.submit(run)
    return jid


def get(jid: str) -> dict | None:
    with _lock:
        job = _jobs.get(jid)
        return dict(job) if job else None
