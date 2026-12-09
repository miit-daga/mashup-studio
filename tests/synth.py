"""Synthetic 'songs' with known tempo, key, downbeats for tests."""

import json

import numpy as np
import soundfile as sf

SR = 44100
MAJOR_STEPS = [0, 2, 4, 5, 7, 9, 11]


def _note(freq, n, sr=SR):
    t = np.arange(n) / sr
    return sum(np.sin(2 * np.pi * freq * h * t) / h for h in (1, 2, 3)) * np.exp(-t * 1.5)


def make_song(path_dir, vid, bpm, tonic=0, duration=90.0, first_beat=0.37,
              tick_hz=None, seed=0):
    """Kick every beat, hats on off-beats, I-V-vi-IV chords changing on each bar.

    If tick_hz is set, adds a short high tick on every beat (used to measure alignment).
    """
    rng = np.random.default_rng(seed)
    n = int(duration * SR)
    x = np.zeros(n)
    beat = 60.0 / bpm
    beats = np.arange(first_beat, duration - 1, beat)
    kt = np.arange(int(0.2 * SR)) / SR
    kick = np.sin(2 * np.pi * (45 + 90 * np.exp(-kt * 35)) * kt) * np.exp(-kt * 14)
    for k, b in enumerate(beats):
        i = int(b * SR)
        amp = 1.0 if k % 4 == 0 else 0.7
        seg = kick[: n - i] * amp
        x[i: i + len(seg)] += seg
        h = int((b + beat / 2) * SR)
        m = int(0.04 * SR)
        if h + m < n:
            x[h: h + m] += 0.15 * rng.standard_normal(m) * np.exp(-np.arange(m) / SR * 90)
        if tick_hz:
            m = int(0.01 * SR)
            x[i: i + m] += 0.5 * np.sin(2 * np.pi * tick_hz * np.arange(m) / SR) * np.hanning(m)
    prog = [0, 4, 5, 3]  # I V vi IV (scale degrees)
    bar = 4 * beat
    for k, b in enumerate(beats[::4]):
        deg = prog[k % 4]
        root = 261.63 * 2 ** ((tonic + MAJOR_STEPS[deg]) / 12)
        third = MAJOR_STEPS[(deg + 2) % 7] + (12 if deg + 2 >= 7 else 0)
        fifth = MAJOR_STEPS[(deg + 4) % 7] + (12 if deg + 4 >= 7 else 0)
        i = int(b * SR)
        m = min(int(bar * SR), n - i)
        for semis in (MAJOR_STEPS[deg], third, fifth):
            x[i: i + m] += 0.12 * _note(261.63 * 2 ** ((tonic + semis) / 12), m)
        x[i: i + m] += 0.15 * _note(root / 2, m)
    x = x / np.abs(x).max() * 0.8
    stereo = np.stack([x, x], axis=1).astype(np.float32)
    d = path_dir / vid
    d.mkdir(parents=True, exist_ok=True)
    sf.write(str(d / "audio.wav"), stereo, SR, subtype="PCM_16")
    (d / "meta.json").write_text(json.dumps({"id": vid, "title": f"Synthetic {bpm} BPM", "duration": duration}))
    return {"beats": beats, "downbeats": beats[::4]}
