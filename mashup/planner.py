"""Turn the user's songs + timestamps into a concrete, beat-aligned timeline.

Output-time conventions
-----------------------
Every song i is played from source time ``in_start`` to ``in_end`` at speed
``rate`` (rate > 1 = faster). Source time t maps to output time
``out_start + (t - in_start) / rate``.

The user's section [start, end] (after snapping) is the part that is "on air".
Transitions are centred on the hand-over point S: song A's ``end`` and song
B's ``start`` both land on S, so A's tail and B's lead-in overlap around it.
"""

from __future__ import annotations

import math
from dataclasses import asdict, dataclass, field

from .analyze import PITCHES, camelot, camelot_compatible, key_name

TRANSITION_TYPES = ("auto", "fade", "blend", "filter", "echo", "cut")
DEFAULT_BARS = 2
OVERLAP_TYPES = ("blend", "filter")
MIN_STRETCH_SEARCH = (0.5, 1.0, 2.0)


@dataclass
class SongPlan:
    index: int
    id: str
    title: str
    duration: float
    native_bpm: float
    mult: float  # beat-grid multiplier (0.5 = treat as half-time, 2 = double-time)
    rate: float  # playback speed factor
    matched: bool  # stretched onto the shared tempo
    effective_bpm: float  # output tempo in grid beats
    pitch: int
    key: str
    camelot: str
    bar_phase: int
    start_req: float
    end_req: float
    start: float
    end: float
    in_start: float = 0.0
    in_end: float = 0.0
    out_start: float = 0.0
    out_on: float = 0.0  # output time where the section starts (= start)
    out_off: float = 0.0  # output time where the section ends (= end)
    bars: float = 0.0
    warnings: list[str] = field(default_factory=list)


@dataclass
class TransitionPlan:
    index: int  # between song index and index + 1
    requested: str
    type: str
    bars: int
    riser: bool
    beatmatched: bool
    overlap: float  # output seconds of overlap (blend/filter)
    echo_len: float  # output seconds of echo tail (echo)
    fade_out: float  # output seconds the outgoing song fades over, ending at the switch (fade)
    fade_in: float  # output seconds the incoming song fades in over, centred on the switch (fade)
    switch: float  # output time of the hand-over
    key_ok: bool
    key_from: str
    key_to: str
    suggested_pitch: int | None
    tempo_from: float
    tempo_to: float
    warnings: list[str] = field(default_factory=list)


# --------------------------------------------------------------------------- helpers


def parse_time(value) -> float:
    """Accept 83, "83", "1:23", "01:23.5", "1:02:03"."""
    if value is None or value == "":
        raise ValueError("missing timestamp")
    if isinstance(value, (int, float)):
        return float(value)
    parts = str(value).strip().split(":")
    total = 0.0
    for p in parts:
        total = total * 60 + float(p)
    return total


def fmt_time(t: float) -> str:
    m, s = divmod(max(t, 0.0), 60)
    return f"{int(m)}:{s:05.2f}"


def nearest_index(grid: list[float], t: float) -> int:
    best, best_d = 0, float("inf")
    for i, g in enumerate(grid):
        d = abs(g - t)
        if d < best_d:
            best, best_d = i, d
    return best


def fold_bpm(bpm: float) -> float:
    while bpm < 80:
        bpm *= 2
    while bpm >= 160:
        bpm /= 2
    return bpm


def best_mult(bpm: float, target: float) -> float:
    return min(MIN_STRETCH_SEARCH, key=lambda m: abs(math.log(target / (bpm * m))))


def choose_target(bpms: list[float], max_stretch: float) -> float:
    """Tempo that lets the most songs be stretched onto it, with least stretch."""
    folded = [fold_bpm(b) for b in bpms if b > 0]
    if not folded:
        return 120.0
    best = None
    for cand in folded:
        matched = []
        for b in bpms:
            r = cand / (b * best_mult(b, cand))
            if abs(r - 1) <= max_stretch:
                matched.append(b * best_mult(b, cand))
        matched.sort()
        mid = matched[len(matched) // 2] if len(matched) % 2 else (
            (matched[len(matched) // 2 - 1] + matched[len(matched) // 2]) / 2)
        cost = sum(abs(math.log(mid / m)) for m in matched)
        key = (-len(matched), cost)
        if best is None or key < best[0]:
            best = (key, mid)
    return round(best[1], 2)


def suggest_pitch(prev_camelot: str, tonic: int, mode: str, max_shift: int = 2) -> int | None:
    for s in sorted(range(-max_shift, max_shift + 1), key=abs):
        if camelot_compatible(prev_camelot, camelot(tonic + s, mode)):
            return s
    return None


# --------------------------------------------------------------------------- main


def make_plan(project: dict, analyses: dict[str, dict], metas: dict[str, dict]) -> dict:
    settings = {
        "tempo_match": False,
        "target_bpm": None,
        "max_stretch": 0.08,
        "snap": "bar",
        "intro_bars": 0,
        "outro": "fade",
        "outro_bars": 4,
        "loudness": -14.0,
        "song_loudness": -16.0,
    }
    settings.update({k: v for k, v in (project.get("settings") or {}).items() if v is not None and v != ""})
    max_stretch = float(settings["max_stretch"])
    tempo_match = bool(settings["tempo_match"])
    songs_in = project.get("songs") or []
    if not songs_in:
        raise ValueError("Add at least one song")

    warnings: list[str] = []
    for s in songs_in:
        if s["id"] not in analyses:
            raise ValueError(f"Song {s['id']} has not been analyzed yet")

    # ---- shared tempo
    native = [analyses[s["id"]]["bpm"] for s in songs_in]
    eligible = [b for b, s in zip(native, songs_in) if not s.get("keep_tempo")]
    target = float(settings["target_bpm"]) if settings["target_bpm"] else choose_target(eligible or native, max_stretch)

    # ---- per-song plan
    songs: list[SongPlan] = []
    for i, s in enumerate(songs_in):
        a = analyses[s["id"]]
        meta = metas.get(s["id"], {})
        bpm = a["bpm"]
        if s.get("tempo_mult"):
            mult = float(s["tempo_mult"])
        else:
            mult = best_mult(bpm, target) if tempo_match else 1.0
        rate = target / (bpm * mult)
        matched = tempo_match and abs(rate - 1) <= max_stretch + 1e-9 and not s.get("keep_tempo")
        if not matched:
            rate = 1.0
        pitch = int(s.get("pitch") or 0)
        tonic = a["key"]["tonic"] + pitch
        mode = a["key"]["mode"]
        phase = s.get("bar_phase")
        phase = int(a["downbeat_phase"] if phase is None else phase) % 4

        duration = a["duration"]
        start_req = min(max(parse_time(s["start"]), 0.0), duration)
        end_req = min(max(parse_time(s["end"]), 0.0), duration)
        sw: list[str] = []
        if end_req <= start_req:
            raise ValueError(f"Song {i + 1}: end ({fmt_time(end_req)}) must be after start ({fmt_time(start_req)})")

        beats = a["beats"]
        downbeats = beats[phase::4]
        start, end = start_req, end_req
        snap = settings["snap"]
        if snap in ("bar", "phrase") and len(downbeats) >= 2:
            si = nearest_index(downbeats, start_req)
            ei = nearest_index(downbeats, end_req)
            if ei <= si:
                ei = min(si + 1, len(downbeats) - 1)
            if snap == "phrase":
                nb = max(4, int(round((ei - si) / 4)) * 4)
                if si + nb < len(downbeats):
                    ei = si + nb
            start, end = downbeats[si], downbeats[ei]
            if ei == si:
                start, end = start_req, end_req
                sw.append("Section is shorter than a bar, so it was not snapped")
        elif snap == "beat" and len(beats) >= 2:
            si = nearest_index(beats, start_req)
            ei = nearest_index(beats, end_req)
            if ei > si:
                start, end = beats[si], beats[ei]
        if i == 0:
            start = start_req  # nothing plays before the first song: keep its intro exactly
        if tempo_match and not matched and not s.get("keep_tempo"):
            sw.append(
                f"{bpm:.1f} BPM is too far from {target:.1f} to stretch "
                f"(limit {max_stretch * 100:.0f}%), so it plays at its own tempo")

        bar_src = 4 * 60.0 / bpm  # bar length in source seconds (4 detected beats)
        songs.append(SongPlan(
            index=i, id=s["id"], title=meta.get("title", s["id"]), duration=duration,
            native_bpm=bpm, mult=mult, rate=rate, matched=matched,
            effective_bpm=bpm * mult * rate, pitch=pitch,
            key=key_name(tonic, mode), camelot=camelot(tonic, mode), bar_phase=phase,
            start_req=start_req, end_req=end_req, start=start, end=end,
            in_start=start, in_end=end, bars=round((end - start) / bar_src, 2), warnings=sw,
        ))

    # ---- transitions
    tr_in = project.get("transitions") or []
    transitions: list[TransitionPlan] = []
    for i in range(len(songs) - 1):
        A, B = songs[i], songs[i + 1]
        t = tr_in[i] if i < len(tr_in) and tr_in[i] else {}
        requested = t.get("type") or "auto"
        if requested not in TRANSITION_TYPES:
            requested = "auto"
        bars = int(t.get("bars") or DEFAULT_BARS)
        beatmatched = abs(A.effective_bpm - B.effective_bpm) / B.effective_bpm < 0.01
        # Auto always uses a plain crossfade: overlapping two vocal sections or
        # echoing one song over another sounded garbled on real songs.
        ttype = requested if requested != "auto" else "fade"
        tw: list[str] = []
        if ttype in OVERLAP_TYPES and not beatmatched:
            tw.append("Tempos don't match, so the overlap may sound messy. Echo or cut is usually cleaner here.")

        key_ok = camelot_compatible(A.camelot, B.camelot)
        a_an = analyses[B.id]["key"]
        sugg = None
        if not key_ok:
            s = suggest_pitch(A.camelot, a_an["tonic"] + B.pitch, a_an["mode"])
            sugg = None if s is None else B.pitch + s

        overlap = 0.0
        echo_len = 0.0
        fade_out = fade_in = 0.0
        out_tempo = A.effective_bpm
        bar_out = 4 * 60.0 / out_tempo
        beat_out = 60.0 / out_tempo
        if ttype in OVERLAP_TYPES:
            half = bars * bar_out / 2
            avail_pre_b = B.start / B.rate
            avail_tail_a = (A.duration - A.end) / A.rate
            seg_a = (A.end - A.start) / A.rate
            seg_b = (B.end - B.start) / B.rate
            half = min(half, avail_pre_b, avail_tail_a, 0.45 * seg_a, 0.45 * seg_b)
            half = math.floor(half / beat_out + 1e-6) * beat_out
            if half < beat_out:
                tw.append("Not enough audio around the cut for an overlap, so it uses a clean cut.")
                ttype = "cut"
            else:
                if half * 2 < bars * bar_out - 1e-6:
                    tw.append(f"Overlap shortened to {half * 2 / bar_out:g} bars (not enough audio around the cut).")
                overlap = half * 2
                A.in_end = A.end + half * A.rate
                B.in_start = B.start - half * B.rate
        if ttype == "fade":
            # A fades out over `bars` bars ending at its end time; B fades in over
            # half that, centred on the hand-over, so both are only quiet together.
            bar_b = 4 * 60.0 / B.effective_bpm
            seg_a = (A.end - A.start) / A.rate
            seg_b = (B.end - B.start) / B.rate
            fade_out = min(bars * bar_out, 0.5 * seg_a)
            fade_in = min(max(bars * bar_b / 2, 60.0 / B.effective_bpm), 0.5 * seg_b)
            pre = min(fade_in / 2, B.start / B.rate)
            B.in_start = B.start - pre * B.rate
            overlap = pre
        if ttype == "echo":
            echo_len = min(max(bars / 4, 1), 4) * bar_out  # 8 bars setting -> 2-bar echo tail
        riser = bool(t.get("riser"))
        transitions.append(TransitionPlan(
            index=i, requested=requested, type=ttype, bars=bars, riser=riser,
            beatmatched=beatmatched, overlap=overlap, echo_len=echo_len,
            fade_out=fade_out, fade_in=fade_in, switch=0.0,
            key_ok=key_ok, key_from=A.camelot, key_to=B.camelot, suggested_pitch=sugg,
            tempo_from=round(A.effective_bpm, 2), tempo_to=round(B.effective_bpm, 2), warnings=tw,
        ))

    # ---- timeline
    for i, S in enumerate(songs):
        if i == 0:
            S.out_start = 0.0
        else:
            S.out_start = songs[i - 1].out_off - (S.start - S.in_start) / S.rate
        S.out_on = S.out_start + (S.start - S.in_start) / S.rate
        S.out_off = S.out_start + (S.end - S.in_start) / S.rate
        if i > 0:
            transitions[i - 1].switch = S.out_on
    last = songs[-1]
    outro = settings["outro"]
    outro_bars = int(settings["outro_bars"] or 0)
    outro_len = 0.0
    if outro == "echo":
        outro_len = max(outro_bars, 1) * 4 * 60.0 / last.effective_bpm
    end_time = max(S.out_start + (S.in_end - S.in_start) / S.rate for S in songs)
    for tr in transitions:
        end_time = max(end_time, tr.switch + tr.echo_len)
    end_time = max(end_time, last.out_off + outro_len)

    return {
        "target_bpm": round(target, 2),
        "settings": settings,
        "songs": [asdict(s) for s in songs],
        "transitions": [asdict(tr) for tr in transitions],
        "outro": {"type": outro, "bars": outro_bars, "length": outro_len},
        "intro": {"bars": int(settings["intro_bars"] or 0)},
        "duration": end_time,
        "warnings": warnings,
        "pitches": PITCHES,
    }
