"""`mashup-helper` command: serve the helper API on this computer only."""

import argparse
import os
from pathlib import Path
from typing import ClassVar

import uvicorn
from pydantic import BaseModel, ConfigDict

from mashup_helper.app import create_app

DEFAULT_PORT = 8765


class Options(BaseModel):
    """Command-line options, parsed into real types."""

    model_config: ClassVar[ConfigDict] = ConfigDict(frozen=True, extra="forbid")
    port: int
    cache: Path


def default_cache() -> Path:
    """Per-user cache folder for downloaded songs."""
    base = os.environ.get("XDG_CACHE_HOME") or str(Path.home() / ".cache")
    return Path(base) / "mashup-helper"


def main(argv: list[str] | None = None) -> None:
    """Parse arguments and run the server until stopped."""
    parser = argparse.ArgumentParser(description="Download YouTube audio for Mashup Studio.")
    _ = parser.add_argument("--port", type=int, default=DEFAULT_PORT)
    _ = parser.add_argument("--cache", type=Path, default=default_cache())
    options = Options.model_validate(vars(parser.parse_args(argv)))
    port, cache = options.port, options.cache
    cache.mkdir(parents=True, exist_ok=True)
    print(f"Mashup Studio helper running on http://127.0.0.1:{port}. Keep this window open.")  # noqa: T201 -- the one line a person reads in the terminal
    uvicorn.run(create_app(cache), host="127.0.0.1", port=port, log_level="warning")
