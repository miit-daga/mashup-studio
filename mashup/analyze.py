"""Beat grid, downbeats, key and loudness analysis for one song."""

from __future__ import annotations

import json

import librosa
import numpy as np
import pyloudnorm
import soundfile as sf

from .beatgrid import beat_grid
from .config import ANALYSIS_SR, PEAKS_PER_SECOND
from .download import song_dir, wav_path

ANALYSIS_VERSION = 5

PITCHES = ["C", "C#", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"]
# Krumhansl-Kessler key profiles
_MAJOR = np.array([6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88])
_MINOR = np.array([6.33, 2.68, 3.52, 5.38, 2.60, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17])
# Camelot wheel number for each tonic pitch class
_CAMELOT_MAJOR = {0: 8, 7: 9, 2: 10, 9: 11, 4: 12, 11: 1, 6: 2, 1: 3, 8: 4, 3: 5, 10: 6, 5: 7}
_CAMELOT_MINOR = {9: 8, 4: 9, 11: 10, 6: 11, 1: 12, 8: 1, 3: 2, 10: 3, 5: 4, 0: 5, 7: 6, 2: 7}


def camelot(tonic: int, mode: str) -> str:
    tonic %= 12
    if mode == "major":
        return f"{_CAMELOT_MAJOR[tonic]}B"
    return f"{_CAMELOT_MINOR[tonic]}A"


def key_name(tonic: int, mode: str) -> str:
    return f"{PITCHES[tonic % 12]} {'major' if mode == 'major' else 'minor'}"


def camelot_compatible(a: str, b: str) -> bool:
    """Same or adjacent Camelot number, either letter.

    The detector often reports a song's relative minor/major (same number,
    other letter), so the letter is not trusted; this also admits the
    diagonal moves DJs use (e.g. 8B -> 9A).
    """
    na, nb = int(a[:-1]), int(b[:-1])
    return (na - nb) % 12 in (0, 1, 11)


def detect_key(y: np.ndarray, sr: int) -> dict:
    # drums smear energy over every pitch class; use the harmonic part only
    harmonic = librosa.effects.harmonic(y, margin=2.0)
    chroma = librosa.feature.chroma_cqt(y=harmonic, sr=sr, hop_length=2048)
    profile = chroma.mean(axis=1)
    best = (-2.0, 0, "major")
    scores = []
    for tonic in range(12):
        for mode, ref in (("major", _MAJOR), ("minor", _MINOR)):
            r = float(np.corrcoef(profile, np.roll(ref, tonic))[0, 1])
            scores.append(r)
            if r > best[0]:
                best = (r, tonic, mode)
    scores.sort(reverse=True)
    conf = scores[0] - scores[1]
    _, tonic, mode = best
    return {
        "tonic": tonic,
        "mode": mode,
        "name": key_name(tonic, mode),
        "camelot": camelot(tonic, mode),
        "confidence": round(float(conf), 3),
    }


def detect_downbeat_phase(y: np.ndarray, sr: int, beat_frames: np.ndarray, hop: int) -> int:
    """Pick which of every 4 beats is the bar start.

    Downbeats tend to carry the strongest kick (low-frequency energy) and the
    chord changes (harmonic novelty). We score the 4 possible phases on both.
    """
    if len(beat_frames) < 8:
        return 0
    S = np.abs(librosa.stft(y, hop_length=hop, n_fft=2048))
    freqs = librosa.fft_frequencies(sr=sr, n_fft=2048)
    low = S[freqs < 150].sum(axis=0)
    low_b = np.array([low[max(f - 1, 0): f + 2].max() for f in beat_frames])

    chroma = librosa.feature.chroma_stft(S=S**2, sr=sr)
    sync = librosa.util.sync(chroma, beat_frames, aggregate=np.median)
    sync = sync / (np.linalg.norm(sync, axis=0, keepdims=True) + 1e-9)
    # novelty of beat k = how different the chord of beats k..k+1 is vs k-2..k-1
    n = sync.shape[1]
    nov = np.zeros(len(beat_frames))
    for k in range(2, min(n - 1, len(beat_frames))):
        before = sync[:, k - 2:k].mean(axis=1)
        after = sync[:, k:k + 2].mean(axis=1)
        nov[k] = 1.0 - float(before @ after / (np.linalg.norm(before) * np.linalg.norm(after) + 1e-9))

    def z(v: np.ndarray) -> np.ndarray:
        return (v - v.mean()) / (v.std() + 1e-9)

    score = z(low_b) + z(nov)
    phase_scores = [score[p::4].mean() for p in range(4)]
    return int(np.argmax(phase_scores))


def compute_peaks(stereo: np.ndarray, sr: int) -> list[float]:
    mono = np.abs(stereo).max(axis=1)
    hop = sr // PEAKS_PER_SECOND
    n = len(mono) // hop
    if n == 0:
        return []
    peaks = mono[: n * hop].reshape(n, hop).max(axis=1)
    return [round(float(p), 3) for p in peaks]


def analyze(vid: str, force: bool = False) -> dict:
    out = song_dir(vid) / "analysis.json"
    if out.exists() and not force:
        cached = json.loads(out.read_text())
        if cached.get("version") == ANALYSIS_VERSION:
            return cached

    stereo, sr = sf.read(str(wav_path(vid)), dtype="float32", always_2d=True)
    duration = len(stereo) / sr
    meter = pyloudnorm.Meter(sr)
    lufs = float(meter.integrated_loudness(stereo)) if duration > 0.5 else -70.0

    y = librosa.resample(stereo.mean(axis=1), orig_sr=sr, target_sr=ANALYSIS_SR)
    grid = beat_grid(y, ANALYSIS_SR)
    beats = np.asarray(grid["beats"])
    bpm = grid["bpm"]
    hop = 512
    beat_frames = librosa.time_to_frames(beats, sr=ANALYSIS_SR, hop_length=hop)
    phase = detect_downbeat_phase(y, ANALYSIS_SR, beat_frames, hop)
    key = detect_key(y, ANALYSIS_SR)

    result = {
        "version": ANALYSIS_VERSION,
        "id": vid,
        "duration": duration,
        "bpm": round(bpm, 2),
        "beats": [round(float(b), 4) for b in beats],
        "downbeat_phase": phase,
        "beat_method": grid["method"],
        "beat_quality": grid["quality"],
        "key": key,
        "lufs": round(lufs, 2),
        "peaks": compute_peaks(stereo, sr),
        "peaks_per_second": PEAKS_PER_SECOND,
    }
    out.write_text(json.dumps(result))
    return result
