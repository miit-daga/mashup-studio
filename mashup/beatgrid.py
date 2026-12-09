"""Precise beat grid.

librosa's beat tracker quantises tempo to whole onset frames and, with a
rigid tightness, drifts on steady music; it also likes to lock onto off-beat
hi-hats. For mashups the grid must be accurate to a few milliseconds, so:

1. a rough tempo comes from librosa;
2. a comb fit on a high-resolution onset envelope (kick + snare bands
   weighted, hats down-weighted) finds the exact period and phase;
3. each grid beat is nudged to the nearby onset peak, with the nudges
   median-smoothed, so slow tempo drift in live recordings is followed;
4. if the kick lands between grid beats, the grid is shifted half a beat;
5. songs that don't fit one tempo (big tempo changes) fall back to librosa's
   beats, still nudged onto onset peaks.
"""

from __future__ import annotations

import librosa
import numpy as np
from scipy.ndimage import median_filter

HOP = 128
# Onset-envelope peaks trail the true attack by ~9 ms (measured on synthetic
# kicks at 92-140 BPM, spread 1.5 ms). Subtracted so cuts never chop an attack.
ONSET_LATENCY = 0.009


def _norm(v: np.ndarray) -> np.ndarray:
    return v / (np.percentile(v, 99) + 1e-9)


def onset_bands(y: np.ndarray, sr: int) -> dict[str, np.ndarray]:
    S = librosa.feature.melspectrogram(y=y, sr=sr, n_fft=1024, hop_length=HOP, n_mels=96, fmax=sr / 2)
    logS = librosa.power_to_db(S, ref=np.max)
    freqs = librosa.mel_frequencies(n_mels=96, fmax=sr / 2)
    low = freqs < 200
    mid = (freqs >= 200) & (freqs < 4000)
    env_low = librosa.onset.onset_strength(S=logS[low], sr=sr, hop_length=HOP, n_fft=1024)
    env_mid = librosa.onset.onset_strength(S=logS[mid], sr=sr, hop_length=HOP, n_fft=1024)
    env_all = librosa.onset.onset_strength(S=logS, sr=sr, hop_length=HOP, n_fft=1024)
    n = min(len(env_low), len(env_mid), len(env_all))
    env_low, env_mid, env_all = env_low[:n], env_mid[:n], env_all[:n]
    return {
        "beat": _norm(env_low) + _norm(env_mid) + 0.5 * _norm(env_all),
        "kick": _norm(env_low) + 0.5 * _norm(env_mid),
    }


def _comb_score(env: np.ndarray, period: float, bins: int = 96) -> tuple[float, float]:
    """Fold env at `period` frames; return (peak strength, phase in frames)."""
    idx = np.arange(len(env))
    ph = ((idx % period) / period * bins).astype(int) % bins
    hist = np.bincount(ph, weights=env, minlength=bins)
    hist = (np.roll(hist, 1) + 2 * hist + np.roll(hist, -1)) / 4
    k = int(np.argmax(hist))
    a, b, c = hist[k - 1], hist[k], hist[(k + 1) % bins]
    denom = a - 2 * b + c
    off = 0.5 * (a - c) / denom if denom != 0 else 0.0
    phase = ((k + off) % bins) / bins * period
    return float(b / (hist.mean() + 1e-9)), float(phase)


def fit_period(env: np.ndarray, p0: float) -> tuple[float, float]:
    best = (-1.0, p0, 0.0)
    for span, steps in ((0.04, 801), (0.0006, 241)):
        centre = best[1] if best[0] > 0 else p0
        for p in centre * (1 + np.linspace(-span, span, steps)):
            s, ph = _comb_score(env, p)
            if s > best[0]:
                best = (s, p, ph)
    return best[1], best[2]


def _peak_offsets(env: np.ndarray, frames: np.ndarray, w: int) -> np.ndarray:
    """Offset (frames) from each frame to the strongest nearby onset peak; nan if weak."""
    thr = np.median(env) * 2.0
    out = np.full(len(frames), np.nan)
    for i, f in enumerate(frames):
        c = int(round(f))
        a, b = max(1, c - w), min(len(env) - 1, c + w + 1)
        if b - a < 3:
            continue
        seg = env[a:b]
        k = int(np.argmax(seg))
        if seg[k] < thr or k in (0, len(seg) - 1):
            continue
        y0, y1, y2 = env[a + k - 1], env[a + k], env[a + k + 1]
        d = y0 - 2 * y1 + y2
        sub = 0.5 * (y0 - y2) / d if d != 0 else 0.0
        out[i] = a + k + sub - f
    return out


def _refine(env: np.ndarray, frames: np.ndarray, w: int) -> tuple[np.ndarray, float]:
    res = _peak_offsets(env, frames, w)
    good = ~np.isnan(res)
    quality = float(np.mean(good & (np.abs(np.nan_to_num(res)) < w * 0.7))) if len(res) else 0.0
    if good.sum() < 4:
        return frames, quality
    filled = np.interp(np.arange(len(res)), np.flatnonzero(good), res[good])
    smooth = median_filter(filled, size=9, mode="nearest")
    return frames + smooth, quality


def beat_grid(y: np.ndarray, sr: int) -> dict:
    fps = sr / HOP
    env = onset_bands(y, sr)
    beat_env, kick_env = env["beat"], env["kick"]
    duration = len(y) / sr

    tempo, lb = librosa.beat.beat_track(y=y, sr=sr, hop_length=512, units="time")
    lb = np.asarray(lb, dtype=float)
    if len(lb) >= 8:
        p0_sec = float(np.median(np.diff(lb)))
    else:
        t = float(np.atleast_1d(tempo)[0])
        if t <= 0:
            return {"beats": [], "bpm": 120.0, "method": "none", "quality": 0.0}
        p0_sec = 60.0 / t
    period, phase = fit_period(beat_env, p0_sec * fps)
    w = max(2, int(round(min(0.035 * fps, period / 6))))

    grid = np.arange(phase, len(beat_env), period)
    refined, quality = _refine(beat_env, grid, w)
    method = "grid"
    if quality < 0.45 and len(lb) >= 8:
        alt, q_alt = _refine(beat_env, lb * fps, w)
        if q_alt > quality + 0.1:
            refined, quality, method = alt, q_alt, "tracked"

    # kick on the beat, not between beats
    def at(e: np.ndarray, fr: np.ndarray) -> float:
        fr = np.clip(np.round(fr).astype(int), 0, len(e) - 1)
        return float(np.mean([e[max(0, f - 2): f + 3].max() for f in fr]))

    if len(refined) > 8:
        mids = refined[:-1] + np.diff(refined) / 2
        if at(kick_env, mids) > 1.15 * at(kick_env, refined):
            refined, _ = _refine(beat_env, mids, w)

    beats = refined / fps - ONSET_LATENCY
    beats = beats[(beats >= 0) & (beats < duration)]
    bpm = 60.0 / float(np.median(np.diff(beats))) if len(beats) > 2 else 60.0 * fps / period
    return {"beats": beats, "bpm": bpm, "method": method, "quality": round(quality, 3)}
