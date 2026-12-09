"""Background download jobs, polled by the web app."""

import threading
import uuid
from collections.abc import Callable
from concurrent.futures import Future, ThreadPoolExecutor
from dataclasses import dataclass, replace
from typing import Literal

from mashup_helper.youtube import DownloadError, VideoInfo

JobStatus = Literal["running", "done", "error"]


@dataclass(frozen=True)
class Job:
    """Snapshot of one download job."""

    id: str
    video: str
    status: JobStatus = "running"
    error: str | None = None
    info: VideoInfo | None = None


class JobBoard:
    """Runs downloads on a small thread pool and keeps their latest state."""

    def __init__(self, workers: int = 2) -> None:
        """Create a board that runs at most `workers` downloads at once."""
        self._pool: ThreadPoolExecutor = ThreadPoolExecutor(max_workers=workers)
        self._jobs: dict[str, Job] = {}
        self._lock: threading.Lock = threading.Lock()

    def submit(self, video: str, work: Callable[[], VideoInfo]) -> Job:
        """Start `work` for `video` and return the new job."""
        job = Job(id=uuid.uuid4().hex[:12], video=video)
        with self._lock:
            self._jobs[job.id] = job
        _done: Future[None] = self._pool.submit(self._run, job.id, work)
        return job

    def get(self, job_id: str) -> Job | None:
        """Latest state of a job, or None for an unknown id."""
        with self._lock:
            return self._jobs.get(job_id)

    def _set(self, job_id: str, **changes: str | VideoInfo) -> None:
        with self._lock:
            self._jobs[job_id] = replace(self._jobs[job_id], **changes)

    def _run(self, job_id: str, work: Callable[[], VideoInfo]) -> None:
        try:
            info = work()
        except DownloadError as error:
            self._set(job_id, status="error", error=str(error))
            return
        self._set(job_id, status="done", info=info)
