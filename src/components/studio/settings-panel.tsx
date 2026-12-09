"use client";

import { useState } from "react";
import { Select, TextField, Toggle } from "@/components/glass/fields";
import { Surface } from "@/components/glass/surface";
import type { MixSettings, Outro, Snap } from "@/engine/types";
import { selectSettings } from "./selectors";
import { useController, useStudio } from "./use-studio";

/** The "Mix settings" panel. Every change is saved and the mix is planned again. */

interface Option<T extends string> {
  readonly value: T;
  readonly label: string;
}

const options = <T extends string>(pairs: readonly (readonly [T, string])[]): Option<T>[] =>
  pairs.map(([value, label]) => ({ value, label }));

const STRETCH = options([
  ["0.04", "4%"],
  ["0.06", "6%"],
  ["0.08", "8%"],
  ["0.12", "12%"],
  ["0.16", "16%"],
]);
const SNAPS = options<Snap>([
  ["phrase", "Phrases (4 bars)"],
  ["bar", "Bars"],
  ["beat", "Beats"],
  ["off", "Exact times"],
]);
const INTROS = options([
  ["0", "None"],
  ["1", "1 bar"],
  ["2", "2 bars"],
  ["4", "4 bars"],
]);
const OUTROS = options<Outro>([
  ["fade", "Fade out"],
  ["echo", "Echo out"],
  ["cut", "Hard stop"],
]);
const OUTRO_BARS = options([
  ["2", "2 bars"],
  ["4", "4 bars"],
  ["8", "8 bars"],
]);
const LOUDNESS = options([
  ["-9", "-9 LUFS, club"],
  ["-11", "-11 LUFS, loud"],
  ["-14", "-14 LUFS, streaming"],
  ["-16", "-16 LUFS, quiet"],
]);

const pick = <T extends string>(list: readonly Option<T>[], value: string | null): T | null =>
  list.find((option) => option.value === value)?.value ?? null;

/** A typed tempo, or null for "pick one automatically". */
function targetOf(text: string): number | null {
  const value = Number(text);
  return text.trim() === "" || !Number.isFinite(value) ? null : value;
}

/** The target tempo, saved when the field is left or Enter is pressed. */
function TargetTempo({ settings }: { readonly settings: MixSettings }) {
  const controller = useController();
  const [text, setText] = useState(settings.targetBpm === null ? "" : String(settings.targetBpm));
  const commit = (): void => {
    const targetBpm = targetOf(text);
    if (targetBpm !== settings.targetBpm) controller.editSettings({ targetBpm });
  };
  return (
    <TextField
      id="s-target"
      label="Target tempo (BPM)"
      size="md"
      type="number"
      inputMode="decimal"
      step={0.1}
      min={40}
      max={220}
      placeholder="auto"
      disabled={!settings.tempoMatch}
      value={text}
      onValueChange={setText}
      onBlur={commit}
      onKeyDown={(event) => {
        if (event.key === "Enter") commit();
      }}
    />
  );
}

function TempoGroup({ settings }: { readonly settings: MixSettings }) {
  const controller = useController();
  return (
    <div className="flex flex-col gap-4">
      <Toggle
        label="Match tempos"
        checked={settings.tempoMatch}
        onChange={(tempoMatch) => {
          controller.editSettings({ tempoMatch, targetBpm: null });
        }}
      />
      <TargetTempo key={String(settings.targetBpm)} settings={settings} />
      <Select
        label="Max tempo change"
        className="w-full!"
        options={STRETCH}
        disabled={!settings.tempoMatch}
        value={String(settings.maxStretch)}
        onValueChange={(value) => {
          controller.editSettings({ maxStretch: Number(value ?? settings.maxStretch) });
        }}
      />
    </div>
  );
}

function EndingGroup({ settings }: { readonly settings: MixSettings }) {
  const controller = useController();
  return (
    <div className="grid grid-cols-[3fr_2fr] gap-3">
      <Select
        label="Ending"
        className="w-full!"
        options={OUTROS}
        value={settings.outro}
        onValueChange={(value) => {
          controller.editSettings({ outro: pick(OUTROS, value) ?? settings.outro });
        }}
      />
      <Select
        label="Length"
        className="w-full!"
        options={OUTRO_BARS}
        value={String(settings.outroBars)}
        onValueChange={(value) => {
          controller.editSettings({ outroBars: Number(value ?? settings.outroBars) });
        }}
      />
    </div>
  );
}

export function SettingsPanel() {
  const controller = useController();
  const settings = useStudio(selectSettings);
  return (
    <Surface className="min-[961px]:sticky min-[961px]:top-6">
      {/* Pinned beside the songs on wide screens; it scrolls on its own when the window is short. */}
      <section
        aria-labelledby="settings-title"
        className="flex flex-col gap-5 p-5 min-[961px]:max-h-[calc(100dvh-13rem)] min-[961px]:overflow-y-auto min-[961px]:overscroll-contain"
      >
        <h2 id="settings-title" className="text-title-2">
          Mix settings
        </h2>
        <TempoGroup settings={settings} />
        <hr className="border-line" />
        <Select
          label="Snap cuts to"
          className="w-full!"
          options={SNAPS}
          value={settings.snap}
          onValueChange={(value) => {
            controller.editSettings({ snap: pick(SNAPS, value) ?? settings.snap });
          }}
        />
        <Select
          label="Fade in"
          className="w-full!"
          options={INTROS}
          value={String(settings.introBars)}
          onValueChange={(value) => {
            controller.editSettings({ introBars: Number(value ?? settings.introBars) });
          }}
        />
        <EndingGroup settings={settings} />
        <Select
          label="Loudness"
          className="w-full!"
          options={LOUDNESS}
          value={String(settings.loudness)}
          onValueChange={(value) => {
            controller.editSettings({ loudness: Number(value ?? settings.loudness) });
          }}
        />
      </section>
    </Surface>
  );
}
