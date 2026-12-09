"""Paths and audio constants shared by every module."""

import os
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CACHE_DIR = Path(os.environ.get("MASHUP_CACHE", ROOT / "cache"))
OUTPUT_DIR = Path(os.environ.get("MASHUP_OUTPUT", ROOT / "output"))
STATIC_DIR = ROOT / "static"

SR = 44100  # working sample rate for rendering
ANALYSIS_SR = 22050  # sample rate used for beat/key analysis
PEAKS_PER_SECOND = 20  # waveform resolution sent to the browser

for _d in (CACHE_DIR, OUTPUT_DIR):
    _d.mkdir(parents=True, exist_ok=True)
