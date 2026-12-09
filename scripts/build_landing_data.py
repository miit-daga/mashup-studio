"""Build static/data/medley.json for the landing page from a rendered plan.

Usage: uv run python scripts/build_landing_data.py output/sample_4songs_v2.json ["Title 1;Title 2;..."]
The JSON written next to every render holds the exact plan; this samples each
song's waveform across the mix timeline with its real fade envelope applied.
"""

import json
import sys
from pathlib import Path

import numpy as np

from mashup.analyze import analyze

POINTS = 480
SHORT_TITLES = 28


def short(title: str) -> str:
    for sep in (" | ", " [", " (", " - "):
        if sep in title:
            title = title.split(sep)[0]
    return title.strip()[:SHORT_TITLES].strip()


def main(plan_file: str, titles: list[str] | None = None) -> None:
    plan = json.loads(Path(plan_file).read_text())["plan"]
    D = plan["duration"]
    t = np.linspace(0, D, POINTS)
    songs = plan["songs"]
    trs = plan["transitions"]
    out_songs = []
    for i, s in enumerate(songs):
        a = analyze(s["id"])
        peaks = np.asarray(a["peaks"])
        pps = a["peaks_per_second"]
        span_end = s["out_start"] + (s["in_end"] - s["in_start"]) / s["rate"]
        src = s["in_start"] + (t - s["out_start"]) * s["rate"]
        idx = np.clip((src * pps).astype(int), 0, len(peaks) - 1)
        amp = np.where((t >= s["out_start"]) & (t <= span_end), peaks[idx], 0.0)
        gain = np.ones_like(t)
        if i > 0:  # fade in from the previous transition
            tr = trs[i - 1]
            a0, a1 = tr["switch"] - tr["fade_in"] / 2, tr["switch"] + tr["fade_in"] / 2
            u = np.clip((t - a0) / max(a1 - a0, 1e-6), 0, 1)
            gain *= 1 - (1 - u) ** 2
        if i < len(songs) - 1:  # fade out into the next
            tr = trs[i]
            b0, b1 = tr["switch"] - tr["fade_out"], tr["switch"]
            u = np.clip((t - b0) / max(b1 - b0, 1e-6), 0, 1)
            gain *= (1 - u) ** 2
        else:  # outro fade
            bars = plan["outro"]["bars"]
            b1 = s["out_off"]
            b0 = b1 - bars * 240.0 / s["effective_bpm"]
            u = np.clip((t - b0) / max(b1 - b0, 1e-6), 0, 1)
            gain *= (1 - u) ** 2
        gain = np.where((t >= s["out_start"]) & (t <= span_end), gain, 0.0)
        out_songs.append({
            "title": titles[i] if titles else short(s["title"]),
            "on": round(s["out_on"], 2),
            "off": round(s["out_off"], 2),
            "start": round(s["start"], 2),
            "end": round(s["end"], 2),
            "bpm": round(s["native_bpm"], 1),
            "key": s["key"],
            "amp": [round(float(v), 3) for v in amp * gain],
            "gain": [round(float(v), 3) for v in gain],
        })
    data = {
        "duration": round(D, 2),
        "points": POINTS,
        "songs": out_songs,
        "transitions": [{"at": round(tr["switch"], 2), "type": tr["type"], "fade_out": round(tr["fade_out"], 2),
                         "fade_in": round(tr["fade_in"], 2)} for tr in trs],
    }
    out = Path("static/data/medley.json")
    out.write_text(json.dumps(data, separators=(",", ":")))
    print(f"wrote {out} ({out.stat().st_size // 1024} KB)")


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2].split(";") if len(sys.argv) > 2 else None)
