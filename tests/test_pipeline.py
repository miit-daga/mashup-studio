import numpy as np
import pytest
import scipy.signal as ss
import soundfile as sf
from synth import SR, make_song

from mashup.analyze import analyze, camelot_compatible
from mashup.config import CACHE_DIR, OUTPUT_DIR
from mashup.planner import parse_time
from mashup.render import load_inputs, preview_window, render
from mashup.planner import make_plan

A_ID, B_ID, C_ID = "AAAAAAAAAA1", "BBBBBBBBBB2", "CCCCCCCCCC3"


@pytest.fixture(scope="module")
def songs():
    return {
        A_ID: make_song(CACHE_DIR, A_ID, 124, tonic=0, tick_hz=3000, seed=1),
        B_ID: make_song(CACHE_DIR, B_ID, 128, tonic=7, first_beat=0.81, tick_hz=7000, seed=2),
        C_ID: make_song(CACHE_DIR, C_ID, 100, tonic=9, first_beat=0.2, seed=3),
    }


def project(*ids, kind="auto", **settings):
    secs = {A_ID: ("0:10", "0:45"), B_ID: ("0:20", "0:55"), C_ID: ("0:15", "0:40")}
    settings.setdefault("tempo_match", True)
    return {
        "songs": [{"id": i, "start": secs[i][0], "end": secs[i][1]} for i in ids],
        "transitions": [{"type": kind, "bars": 8} for _ in ids[1:]],
        "settings": settings,
    }


def test_parse_time_and_camelot():
    assert parse_time("1:23") == 83
    assert parse_time("01:02:03.5") == 3723.5
    assert parse_time(42) == 42
    assert camelot_compatible("8B", "9B") and camelot_compatible("8B", "8A")
    assert camelot_compatible("12A", "1A") and not camelot_compatible("8B", "3A")


def test_analysis_finds_tempo_downbeats_key(songs):
    for vid, bpm, key in ((A_ID, 124, "8B"), (B_ID, 128, "9B"), (C_ID, 100, "11B")):
        a = analyze(vid, force=True)
        assert abs(a["bpm"] - bpm) < 1.0, (vid, a["bpm"])
        truth = songs[vid]
        beats = np.array(a["beats"])
        err = [np.abs(truth["beats"] - b).min() for b in beats]
        assert np.median(err) < 0.02
        db = beats[a["downbeat_phase"]::4]
        db_err = [np.abs(truth["downbeats"] - d).min() for d in db[2:-2]]
        assert np.median(db_err) < 0.03, "downbeat phase wrong"
        # relative major/minor (same Camelot number) is an accepted answer
        assert a["key"]["camelot"][:-1] == key[:-1], (vid, a["key"])


def test_plan_tempo_snap_and_timeline(songs):
    analyses, metas = load_inputs(project(A_ID, B_ID, C_ID))
    plan = make_plan(project(A_ID, B_ID, C_ID), analyses, metas)
    assert abs(plan["target_bpm"] - 126) < 1.5
    a, b, c = plan["songs"]
    assert a["matched"] and b["matched"] and not c["matched"]
    assert a["start"] == 10.0  # first song keeps its exact start (nothing plays before it)
    assert np.abs(songs[B_ID]["downbeats"] - b["start"]).min() < 0.03
    for s, sid in ((a, A_ID), (b, B_ID)):
        assert np.abs(songs[sid]["downbeats"] - s["end"]).min() < 0.03
    t1, t2 = plan["transitions"]
    assert t1["type"] == "fade" and t1["beatmatched"] and t2["type"] == "fade" and not t2["beatmatched"]
    assert abs(t1["fade_out"] - 8 * 240 / plan["target_bpm"]) < 0.01
    bp = make_plan(project(A_ID, B_ID, kind="blend"), analyses, metas)["transitions"][0]
    assert bp["type"] == "blend" and abs(bp["overlap"] - 8 * 240 / plan["target_bpm"]) < 0.01
    assert abs(t1["switch"] - a["out_off"]) < 1e-6 and abs(t1["switch"] - b["out_on"]) < 1e-6
    assert abs(t2["switch"] - b["out_off"]) < 1e-6 and abs(t2["switch"] - c["out_on"]) < 1e-6


def _tick_times(x, hz, t0, t1):
    seg = x[int(t0 * SR): int(t1 * SR), 0]
    sos = ss.butter(4, [hz * 0.85, hz * 1.15], "band", fs=SR, output="sos")
    env = ss.sosfiltfilt(ss.butter(2, 300, "low", fs=SR, output="sos"), np.abs(ss.sosfiltfilt(sos, seg)))
    pk, _ = ss.find_peaks(env, distance=int(0.3 * SR), height=env.max() * 0.25)
    return t0 + pk / SR


def test_tempo_match_off_keeps_speed(songs):
    analyses, metas = load_inputs(project(A_ID, B_ID))
    plan = make_plan(project(A_ID, B_ID, tempo_match=False), analyses, metas)
    assert all(s["rate"] == 1.0 for s in plan["songs"])


def test_fade_is_audible_and_does_not_stack(songs):
    res = render(project(A_ID, B_ID, tempo_match=False), name="fade")
    x, _ = sf.read(str(OUTPUT_DIR / res["files"]["wav"]))
    tr = res["plan"]["transitions"][0]
    S, fo = tr["switch"], tr["fade_out"]
    rms = lambda a, b: np.sqrt(np.mean(x[int(a * SR):int(b * SR)] ** 2))  # noqa: E731
    before, mid, after = rms(S - fo - 2, S - fo), rms(S - fo * 0.55, S - fo * 0.45), rms(S + 2, S + 4)
    assert mid < 0.5 * before, "outgoing song should be clearly quieter halfway through the fade"
    assert after > 0.6 * before, "incoming song should be back at full level"


def test_render_blend_is_beat_aligned(songs):
    proj = project(A_ID, B_ID, kind="blend")
    res = render(proj)
    x, sr = sf.read(str(OUTPUT_DIR / res["files"]["wav"]))
    assert sr == SR
    assert (OUTPUT_DIR / res["files"]["mp3"]).exists()
    assert res["peak_db"] <= -0.99
    assert abs(res["lufs"] - (-14)) < 1.0
    tr = res["plan"]["transitions"][0]
    S, h = tr["switch"], tr["overlap"] / 2
    ta = _tick_times(x, 3000, S - h * 0.8, S + h * 0.3)
    tb = _tick_times(x, 7000, S - h * 0.3, S + h * 0.8)
    offsets = [tb[np.abs(tb - t).argmin()] - t for t in ta if np.abs(tb - t).min() < 0.1]
    assert len(offsets) >= 4
    assert abs(np.median(offsets)) < 0.012, f"beats off by {np.median(offsets) * 1000:.1f} ms"
    assert np.max(np.abs(offsets)) < 0.03


def test_render_all_types_and_preview(songs):
    for kind in ("filter", "echo", "cut"):
        proj = project(A_ID, B_ID, C_ID, outro="echo", intro_bars=2)
        proj["transitions"][0] = {"type": kind, "bars": 8, "riser": True}
        res = render(proj, name=f"t_{kind}")
        x, _ = sf.read(str(OUTPUT_DIR / res["files"]["wav"]))
        assert np.isfinite(x).all() and np.abs(x).max() <= 0.892
        assert abs(len(x) / SR - res["plan"]["duration"]) < 0.05
    plan = res["plan"]
    w = preview_window(plan, 1)
    pv = render(proj, window=w, name="pv")
    assert abs(pv["duration"] - (w[1] - w[0])) < 0.05
