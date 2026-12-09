"""Render a plan into audio: stretch, transitions, effects, mix, master, export."""

from __future__ import annotations

import json
import math
import subprocess
import time
from collections.abc import Callable
from dataclasses import dataclass, field

import numpy as np
import pyloudnorm
import soundfile as sf

from . import dsp
from .analyze import analyze
from .config import OUTPUT_DIR, SR
from .download import meta_path, wav_path
from .planner import make_plan

Progress = Callable[[float, str], None]


@dataclass
class Track:
    plan: dict
    audio: np.ndarray  # stretched, loudness-matched, before envelopes
    offset: int  # absolute output sample of audio[0]
    g_low: np.ndarray = field(init=False)
    g_high: np.ndarray = field(init=False)
    sweeps: list = field(default_factory=list)
    split: bool = False

    def __post_init__(self) -> None:
        n = len(self.audio)
        self.g_low = np.ones(n, np.float32)
        self.g_high = np.ones(n, np.float32)

    def idx(self, t: float) -> int:
        return int(round(t * SR)) - self.offset

    def both(self, fn, a: int, b: int) -> None:
        fn(self.g_low, a, b)
        fn(self.g_high, a, b)

    def finish(self) -> np.ndarray:
        if not self.split and not self.sweeps:
            return self.audio * self.g_high[:, None]
        low, high = dsp.split_bands(self.audio)
        for mode, a, b, f0, f1 in self.sweeps:
            dsp.sweep(high, a, b, mode, f0, f1)
        return low * self.g_low[:, None] + high * self.g_high[:, None]


def load_inputs(project: dict) -> tuple[dict, dict]:
    analyses, metas = {}, {}
    for s in project.get("songs") or []:
        vid = s["id"]
        if vid in analyses:
            continue
        if not wav_path(vid).exists():
            raise ValueError(f"Song {vid} is not downloaded yet. Click Analyze first.")
        analyses[vid] = analyze(vid)
        metas[vid] = json.loads(meta_path(vid).read_text()) if meta_path(vid).exists() else {}
    return analyses, metas


def _read(vid: str, a: float, b: float) -> np.ndarray:
    with sf.SoundFile(str(wav_path(vid))) as f:
        s0 = max(0, int(round(a * f.samplerate)))
        s1 = min(f.frames, int(round(b * f.samplerate)))
        f.seek(s0)
        return f.read(max(0, s1 - s0), dtype="float32", always_2d=True)


def _segment_gain(vid: str, start: float, end: float, target: float) -> float:
    x = _read(vid, start, end)
    if len(x) < SR:
        return 1.0
    lufs = pyloudnorm.Meter(SR).integrated_loudness(x)
    if not math.isfinite(lufs):
        return 1.0
    return float(10 ** (np.clip(target - lufs, -12, 12) / 20))


def _add(buf: np.ndarray, start: int, audio: np.ndarray) -> None:
    a = max(0, start)
    b = min(len(buf), start + len(audio))
    if b > a:
        buf[a:b] += audio[a - start: b - start]


def render(project: dict, progress: Progress | None = None,
           window: tuple[float, float] | None = None, name: str | None = None) -> dict:
    """Render the whole medley, or only the output-time `window` (for previews)."""
    prog = progress or (lambda p, m: None)
    analyses, metas = load_inputs(project)
    plan = make_plan(project, analyses, metas)
    st = plan["settings"]
    songs, trs = plan["songs"], plan["transitions"]
    w0, w1 = window if window else (0.0, plan["duration"])

    # ---- stretch each song section that touches the window
    tracks: list[Track | None] = []
    for i, S in enumerate(songs):
        prog(0.05 + 0.6 * i / len(songs), f"Time-stretching song {i + 1}/{len(songs)}")
        rate = S["rate"]
        out_end = S["out_start"] + (S["in_end"] - S["in_start"]) / rate
        oa, ob = max(S["out_start"], w0 - 1.0), min(out_end, w1 + 1.0)
        if ob <= oa:
            tracks.append(None)
            continue
        src_a = S["in_start"] + (oa - S["out_start"]) * rate
        src_b = S["in_start"] + (ob - S["out_start"]) * rate
        gain = _segment_gain(S["id"], S["start"], S["end"], float(st["song_loudness"]))
        x = _read(S["id"], src_a, src_b) * gain
        y = dsp.stretch(x, rate, S["pitch"])
        tracks.append(Track(plan=S, audio=y, offset=int(round(oa * SR))))

    extras: list[tuple[int, np.ndarray]] = []
    ms = lambda v: int(SR * v / 1000)  # noqa: E731

    # ---- transitions
    prog(0.7, "Building transitions")
    for tr in trs:
        A, B = tracks[tr["index"]], tracks[tr["index"] + 1]
        Sw = tr["switch"]
        beat = 60.0 / songs[tr["index"]]["effective_bpm"]
        bar = 4 * beat
        h = tr["overlap"] / 2
        q = beat / 2  # bass swap happens over the half-beat before the downbeat
        kind = tr["type"]
        if kind == "fade":
            if A:
                A.both(dsp.audible_out, A.idx(Sw - tr["fade_out"]), A.idx(Sw))
            if B:
                fi = tr["fade_in"]
                B.both(dsp.audible_in, B.idx(Sw - fi / 2), B.idx(Sw + fi / 2))
        elif kind == "blend":
            if A:
                A.split = True
                dsp.fade_out(A.g_high, A.idx(Sw - h), A.idx(Sw + h))
                dsp.fade_out(A.g_low, A.idx(Sw - q), A.idx(Sw))
            if B:
                B.split = True
                dsp.fade_in(B.g_high, B.idx(Sw - h), B.idx(Sw + h))
                dsp.fade_in(B.g_low, B.idx(Sw - q), B.idx(Sw))
        elif kind == "filter":
            if A:
                A.split = True
                dsp.fade_out(A.g_high, A.idx(Sw), A.idx(Sw + h))
                dsp.fade_out(A.g_low, A.idx(Sw - q), A.idx(Sw))
                A.sweeps.append(("HPF24", A.idx(Sw - h), A.idx(Sw + h), 40.0, 2500.0))
            if B:
                B.split = True
                dsp.fade_in(B.g_high, B.idx(Sw - h), B.idx(Sw))
                dsp.fade_in(B.g_low, B.idx(Sw - q), B.idx(Sw))
                B.sweeps.append(("LPF24", B.idx(Sw - h), B.idx(Sw) + ms(60), 250.0, 18000.0))
        elif kind == "echo":
            if A:
                src = A.audio[max(0, A.idx(Sw - beat)): max(0, A.idx(Sw))]
                if len(src) > ms(50):
                    extras.append((int(round((Sw - beat) * SR)), dsp.echo_tail(src, beat, tr["echo_len"])))
                A.both(dsp.fade_out, A.idx(Sw) - ms(15), A.idx(Sw))
            if B:
                B.both(dsp.fade_in, B.idx(Sw), B.idx(Sw) + ms(5))
        else:  # cut
            if A:
                A.both(dsp.fade_out, A.idx(Sw) - ms(6), A.idx(Sw))
            if B:
                B.both(dsp.fade_in, B.idx(Sw), B.idx(Sw) + ms(6))
        if tr["riser"]:
            a_len = songs[tr["index"]]["out_off"] - songs[tr["index"]]["out_on"]
            length = min(4 * bar, 0.8 * a_len)
            r, _tail = dsp.riser(length, seed=tr["index"])
            extras.append((int(round((Sw - length) * SR)), r))

    # ---- intro / outro
    first, last = songs[0], songs[-1]
    T0, TN = tracks[0], tracks[-1]
    if T0:
        bar0 = 240.0 / first["effective_bpm"]
        ib = plan["intro"]["bars"]
        T0.both(dsp.audible_in if ib else dsp.fade_in, T0.idx(first["out_on"]),
                T0.idx(first["out_on"] + ib * bar0) if ib else T0.idx(first["out_on"]) + ms(5))
    if TN:
        beatn = 60.0 / last["effective_bpm"]
        off = last["out_off"]
        ob = plan["outro"]["bars"]
        otype = plan["outro"]["type"]
        if otype == "fade" and ob:
            TN.both(dsp.audible_out, TN.idx(off - ob * 4 * beatn), TN.idx(off))
        elif otype == "echo":
            src = TN.audio[max(0, TN.idx(off - beatn)): max(0, TN.idx(off))]
            if len(src) > ms(50):
                extras.append((int(round((off - beatn) * SR)), dsp.echo_tail(src, beatn, plan["outro"]["length"])))
            TN.both(dsp.fade_out, TN.idx(off) - ms(15), TN.idx(off))
        else:
            TN.both(dsp.fade_out, TN.idx(off) - ms(8), TN.idx(off))

    # ---- mix
    prog(0.8, "Mixing")
    base = int(round(w0 * SR))
    n = int(math.ceil((w1 - w0) * SR))
    mix = np.zeros((n, 2), np.float32)
    for T in tracks:
        if T:
            _add(mix, T.offset - base, T.finish())
    for off, audio in extras:
        _add(mix, off - base, audio)

    # ---- master
    prog(0.9, "Mastering")
    target = float(st["loudness"])
    if window is None and n > SR:
        lufs = pyloudnorm.Meter(SR).integrated_loudness(mix)
        gain_db = target - lufs if math.isfinite(lufs) else 0.0
    else:
        gain_db = target - float(st["song_loudness"])
    mixed = dsp.limiter(mix * 10 ** (gain_db / 20), ceiling_db=-1.0)
    if window is None and n > SR:
        # the limiter shaves some loudness off; up to two corrective passes (max +4 dB)
        boost = 0.0
        for _ in range(2):
            lufs = pyloudnorm.Meter(SR).integrated_loudness(mixed)
            if not math.isfinite(lufs) or target - lufs < 0.3 or boost >= 4.0:
                break
            step = min(4.0 - boost, target - lufs)
            boost += step
            gain_db += step
            mixed = dsp.limiter(mix * 10 ** (gain_db / 20), ceiling_db=-1.0)
    mix = mixed
    if window is not None:
        e = min(ms(40), n // 4)
        mix[:e] *= np.linspace(0, 1, e)[:, None]
        mix[-e:] *= np.linspace(1, 0, e)[:, None]

    # ---- export
    prog(0.95, "Exporting")
    stamp = time.strftime("%Y%m%d_%H%M%S")
    stem = name or f"mashup_{stamp}"
    folder = OUTPUT_DIR / ("previews" if window else "")
    folder.mkdir(parents=True, exist_ok=True)
    wav = folder / f"{stem}.wav"
    sf.write(str(wav), mix, SR, subtype="PCM_24" if window is None else "PCM_16")
    files = {"wav": wav.relative_to(OUTPUT_DIR).as_posix()}
    if window is None:
        mp3 = folder / f"{stem}.mp3"
        subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", str(wav), "-c:a", "libmp3lame",
                        "-b:a", "320k", "-metadata", "title=Mashup", str(mp3)], check=True)
        files["mp3"] = mp3.relative_to(OUTPUT_DIR).as_posix()
        (folder / f"{stem}.json").write_text(json.dumps({"project": project, "plan": plan}, indent=1))
        final_lufs = pyloudnorm.Meter(SR).integrated_loudness(mix) if n > SR else None
    else:
        final_lufs = None
    prog(1.0, "Done")
    return {
        "files": files,
        "duration": n / SR,
        "window": [w0, w1],
        "lufs": None if final_lufs is None or not math.isfinite(final_lufs) else round(final_lufs, 1),
        "peak_db": round(20 * math.log10(float(np.abs(mix).max()) + 1e-9), 2),
        "plan": plan,
    }


def preview_window(plan: dict, index: int, pad: float = 6.0) -> tuple[float, float]:
    tr = plan["transitions"][index]
    h = tr["overlap"] / 2
    pre = max(h, 240.0 / plan["songs"][index]["effective_bpm"] * 2 if tr["riser"] else h)
    after = max(h, tr["echo_len"])
    w0 = max(0.0, tr["switch"] - pre - pad)
    w1 = min(plan["duration"], tr["switch"] + after + pad)
    return w0, w1
