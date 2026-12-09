import type { MixSettings, Outro, Snap } from "../engine/types";
import { find } from "./dom";

/** The "Mix settings" panel: reads and writes MixSettings. */

const SNAPS: readonly Snap[] = ["off", "beat", "bar", "phrase"];
const OUTROS: readonly Outro[] = ["fade", "echo", "cut"];

const pick = <T extends string>(options: readonly T[], value: string, fallback: T): T =>
  options.find((option) => option === value) ?? fallback;

export function bindSettings(
  settings: MixSettings,
  onChange: (next: MixSettings) => void,
): (s: MixSettings) => void {
  const match = find(document, "#s-match", HTMLInputElement);
  const target = find(document, "#s-target", HTMLInputElement);
  const stretch = find(document, "#s-stretch", HTMLSelectElement);
  const snap = find(document, "#s-snap", HTMLSelectElement);
  const intro = find(document, "#s-intro", HTMLSelectElement);
  const outro = find(document, "#s-outro", HTMLSelectElement);
  const outroBars = find(document, "#s-outro-bars", HTMLSelectElement);
  const loud = find(document, "#s-loud", HTMLSelectElement);
  const read = (): MixSettings => ({
    ...settings,
    tempoMatch: match.checked,
    targetBpm: match.checked && target.value !== "" ? Number(target.value) : null,
    maxStretch: Number(stretch.value),
    snap: pick(SNAPS, snap.value, "bar"),
    introBars: Number(intro.value),
    outro: pick(OUTROS, outro.value, "fade"),
    outroBars: Number(outroBars.value),
    loudness: Number(loud.value),
  });
  const show = (s: MixSettings): void => {
    match.checked = s.tempoMatch;
    target.value = s.targetBpm === null ? "" : String(s.targetBpm);
    target.disabled = !s.tempoMatch;
    stretch.disabled = !s.tempoMatch;
    stretch.value = String(s.maxStretch);
    snap.value = s.snap;
    intro.value = String(s.introBars);
    outro.value = s.outro;
    outroBars.value = String(s.outroBars);
    loud.value = String(s.loudness);
  };
  show(settings);
  for (const control of [match, target, stretch, snap, intro, outro, outroBars, loud]) {
    control.addEventListener("change", () => {
      const next = read();
      show(next);
      onChange(next);
    });
  }
  return show;
}
