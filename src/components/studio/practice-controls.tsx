"use client";

import { Button } from "@/components/glass/button";
import { ButtonLink } from "@/components/glass/button-link";
import { Select } from "@/components/glass/fields";
import { SPEEDS, type Speed } from "./mix-output";
import { selectPractice } from "./selectors";
import { useController, useStudio } from "./use-studio";

/**
 * Practice speed for people learning a routine: the mix plays slower at the same pitch, and a
 * slowed copy can be made and downloaded.
 */

const percent = (speed: number): string => String(Math.round(speed * 100));

const OPTIONS = SPEEDS.map((speed) => ({ value: String(speed), label: `${percent(speed)}%` }));

const speedOf = (value: string | null): Speed => SPEEDS.find((s) => String(s) === value) ?? 1;

export function PracticeControls() {
  const controller = useController();
  const { speed, practice, canMake } = useStudio(selectPractice);
  const pct = percent(speed);
  return (
    <>
      <Select
        label="Speed"
        className="w-auto! flex-row! items-center gap-2! [&>[data-glass-host]]:w-28"
        options={OPTIONS}
        value={String(speed)}
        onValueChange={(value) => {
          controller.output.setSpeed(speedOf(value));
        }}
      />
      {speed !== 1 && practice === null ? (
        <Button
          size="sm"
          className="pointer-coarse:h-12"
          disabled={!canMake}
          onClick={() => controller.output.makePracticeCopy()}
        >
          {`Make ${pct}% copy`}
        </Button>
      ) : null}
      {speed !== 1 && practice !== null ? (
        <ButtonLink
          href={practice.url}
          download={`medley-${pct}pct.${practice.extension}`}
          size="sm"
          className="pointer-coarse:h-12"
        >
          {`Download ${pct}% ${practice.extension.toUpperCase()}`}
        </ButtonLink>
      ) : null}
    </>
  );
}
