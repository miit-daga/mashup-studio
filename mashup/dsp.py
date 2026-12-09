"""Audio building blocks: band split, gain curves, filter sweeps, echo, riser, limiter.

All audio arrays are float32 shaped (samples, channels).
"""

from __future__ import annotations

import numpy as np
import pedalboard
import scipy.signal as ss
from scipy.ndimage import minimum_filter1d, uniform_filter1d

from .config import SR

BASS_SPLIT_HZ = 180.0


def to_pb(x: np.ndarray) -> np.ndarray:
    return np.ascontiguousarray(x.T, dtype=np.float32)


def from_pb(x: np.ndarray) -> np.ndarray:
    return np.ascontiguousarray(x.T, dtype=np.float32)


def stretch(x: np.ndarray, rate: float, semitones: float) -> np.ndarray:
    """Time-stretch (rate > 1 = faster) and pitch-shift with Rubber Band.

    high_quality=False on purpose: the R3 engine drifts up to ~70 ms over a
    minute in offline use, which breaks beat alignment. The R2 engine stays
    within a few ms.
    """
    if abs(rate - 1) < 1e-6 and semitones == 0:
        return x
    y = pedalboard.time_stretch(
        to_pb(x), SR, stretch_factor=float(rate), pitch_shift_in_semitones=float(semitones),
        high_quality=False, transient_mode="crisp", preserve_formants=True,
    )
    return from_pb(y)


def split_bands(x: np.ndarray, hz: float = BASS_SPLIT_HZ) -> tuple[np.ndarray, np.ndarray]:
    """Zero-phase split; low + high reconstructs x exactly."""
    sos = ss.butter(4, hz, "low", fs=SR, output="sos")
    low = ss.sosfiltfilt(sos, x, axis=0).astype(np.float32)
    return low, (x - low).astype(np.float32)


def static_filter(x: np.ndarray, kind: str, hz: float, order: int = 2) -> np.ndarray:
    sos = ss.butter(order, hz, kind, fs=SR, output="sos")
    return ss.sosfilt(sos, x, axis=0).astype(np.float32)


# --------------------------------------------------------------------------- gain curves


def _span(n: int, a: int, b: int) -> tuple[int, int]:
    return max(0, min(n, a)), max(0, min(n, b))


def fade_in(g: np.ndarray, a: int, b: int) -> None:
    """Silence before a, equal-power rise a..b."""
    n = len(g)
    if b <= a:
        b = a + 1
    ca, cb = _span(n, a, b)
    g[:ca] = 0.0
    if cb > ca:
        t = (np.arange(ca, cb) - a) / (b - a)
        g[ca:cb] *= np.sin(0.5 * np.pi * t)


def fade_out(g: np.ndarray, a: int, b: int) -> None:
    """Equal-power fall a..b, silence after b."""
    n = len(g)
    if b <= a:
        b = a + 1
    ca, cb = _span(n, a, b)
    if cb > ca:
        t = (np.arange(ca, cb) - a) / (b - a)
        g[ca:cb] *= np.cos(0.5 * np.pi * t)
    g[cb:] = 0.0


def audible_out(g: np.ndarray, a: int, b: int) -> None:
    """Fade-out you can hear all the way: (1 - t)^2, about -12 dB at the midpoint."""
    n = len(g)
    if b <= a:
        b = a + 1
    ca, cb = _span(n, a, b)
    if cb > ca:
        t = (np.arange(ca, cb) - a) / (b - a)
        g[ca:cb] *= (1 - t) ** 2
    g[cb:] = 0.0


def audible_in(g: np.ndarray, a: int, b: int) -> None:
    """Fade-in mirror of audible_out: 1 - (1 - t)^2."""
    n = len(g)
    if b <= a:
        b = a + 1
    ca, cb = _span(n, a, b)
    g[:ca] = 0.0
    if cb > ca:
        t = (np.arange(ca, cb) - a) / (b - a)
        g[ca:cb] *= 1 - (1 - t) ** 2


def linear_out(g: np.ndarray, a: int, b: int) -> None:
    n = len(g)
    ca, cb = _span(n, a, b)
    if cb > ca:
        g[ca:cb] *= 1 - (np.arange(ca, cb) - a) / max(b - a, 1)
    g[cb:] = 0.0


# --------------------------------------------------------------------------- filter sweeps


def sweep(x: np.ndarray, a: int, b: int, mode: str, f0: float, f1: float,
          resonance: float = 0.25, xfade: int = 1024) -> None:
    """In place: run x[a:b] through a ladder filter whose cutoff glides f0 -> f1.

    Crossfades from dry into the filter at the start and back to dry at the end
    so the region boundaries never click.
    """
    n = len(x)
    a, b = max(0, a), min(n, b)
    if b - a < 4 * xfade:
        return
    lf = pedalboard.LadderFilter(
        mode=getattr(pedalboard.LadderFilter.Mode, mode), cutoff_hz=f0, resonance=resonance, drive=1.0
    )
    region = x[a:b]
    out = np.empty_like(region)
    block = 512
    nblocks = (len(region) + block - 1) // block
    for k in range(nblocks):
        frac = (k + 0.5) / nblocks
        lf.cutoff_hz = float(f0 * (f1 / f0) ** frac)
        sl = slice(k * block, min((k + 1) * block, len(region)))
        out[sl] = from_pb(lf(to_pb(region[sl]), SR, reset=False))
    w = np.ones(len(region), dtype=np.float32)
    w[:xfade] = np.linspace(0, 1, xfade)
    w[-xfade:] = np.linspace(1, 0, xfade)
    x[a:b] = region * (1 - w[:, None]) + out * w[:, None]


# --------------------------------------------------------------------------- effects


def echo_tail(src: np.ndarray, beat: float, length: float) -> np.ndarray:
    """Tempo-synced echo + reverb of the last beat, decaying over `length` seconds."""
    src = src.copy()
    ramp = min(256, len(src))
    src[:ramp] *= np.linspace(0, 1, ramp)[:, None]
    src = static_filter(src, "high", 220.0)
    n_tail = int(length * SR)
    inp = np.concatenate([src, np.zeros((n_tail, src.shape[1]), np.float32)])
    board = pedalboard.Pedalboard([
        pedalboard.Delay(delay_seconds=beat * 0.75, feedback=0.45, mix=1.0),
        pedalboard.Reverb(room_size=0.75, damping=0.45, wet_level=0.35, dry_level=0.8, width=1.0),
    ])
    out = from_pb(board(to_pb(inp), SR))
    env = np.ones(len(out), np.float32)
    linear_out(env, int(len(out) * 0.45), len(out))
    return out * env[:, None] * 0.85


def riser(length: float, level_db: float = -22.0, seed: int = 0) -> tuple[np.ndarray, int]:
    """White-noise sweep that builds into the drop.

    Returns (audio, tail) where audio[len - tail] is the moment the build ends.
    """
    rng = np.random.default_rng(seed)
    n = int(length * SR)
    noise = rng.standard_normal((n, 2)).astype(np.float32)
    sweep(noise, 0, n, "BPF12", 300.0, 9000.0, resonance=0.45, xfade=8)
    t = np.linspace(0, 1, n, dtype=np.float32)
    noise *= (t ** 2.2)[:, None]
    tail_n = int(1.5 * SR)
    noise = np.concatenate([noise, np.zeros((tail_n, 2), np.float32)])
    noise = from_pb(pedalboard.Reverb(room_size=0.8, wet_level=0.3, dry_level=0.8)(to_pb(noise), SR))
    peak_rms = np.sqrt(np.mean(noise[n - SR // 4: n] ** 2)) + 1e-9
    noise *= (10 ** (level_db / 20)) / peak_rms
    return noise.astype(np.float32), tail_n


def limiter(x: np.ndarray, ceiling_db: float = -1.0, lookahead_ms: float = 5.0,
            release_ms: float = 120.0) -> np.ndarray:
    """Look-ahead brickwall limiter; output never exceeds the ceiling."""
    ceiling = 10 ** (ceiling_db / 20)
    peak = np.abs(x).max(axis=1)
    req = np.minimum(1.0, ceiling / (peak + 1e-12))
    la = max(1, int(SR * lookahead_ms / 1000))
    g = minimum_filter1d(req, size=2 * la + 1)
    g = uniform_filter1d(g, size=la + 1)
    # smooth release on 32-sample blocks
    B = 32
    nb = (len(g) + B - 1) // B
    padded = np.pad(g, (0, nb * B - len(g)), constant_values=1.0)
    gd = padded.reshape(nb, B).min(axis=1)
    rel = float(np.exp(-B / (SR * release_ms / 1000)))
    sm = np.empty_like(gd)
    cur = 1.0
    for i, v in enumerate(gd):
        cur = v if v < cur else v + (cur - v) * rel
        sm[i] = cur
    env = np.interp(np.arange(len(g)), np.arange(nb) * B + B / 2, sm)
    env = np.minimum(env, g)
    y = x * env[:, None].astype(np.float32)
    return np.clip(y, -ceiling, ceiling).astype(np.float32)
