import type { ComponentProps } from "react";
import { Switch as GlassSwitch } from "@/components/liquid-glass/controls/Switch";
import { GlassInput } from "@/components/liquid-glass/glass-input";
import { GlassSelect } from "@/components/liquid-glass/glass-select";
import { WARM_GLASS } from "./look";

export type SelectProps = Omit<ComponentProps<typeof GlassSelect>, "tempo">;

/** A select whose list swells out of its button. `label` is required and tied to the button. */
export function Select(props: Readonly<SelectProps>) {
  return <GlassSelect {...props} />;
}

export type TextFieldProps = Omit<
  ComponentProps<typeof GlassInput>,
  "material" | "optics" | "id" | "size"
> & {
  /** Visible label, tied to the input. A placeholder is never a label. */
  readonly label: string;
  /** The input's id; the label points at it. */
  readonly id: string;
  /** `lg` (default): 48 px, a comfortable touch target. `md`: 40 px, dense desktop toolbars. */
  readonly size?: "md" | "lg";
};

/** A labelled glass text field with a clear button. Text is 16 px on phones so iOS never zooms. */
export function TextField({
  label,
  id,
  size = "lg",
  className = "",
  ...rest
}: Readonly<TextFieldProps>) {
  return (
    <div className={`flex flex-col gap-2 ${className}`}>
      <label htmlFor={id} className="text-title-4">
        {label}
      </label>
      <GlassInput id={id} size={size} optics={WARM_GLASS} className="w-full" {...rest} />
    </div>
  );
}

export type ToggleProps = Omit<ComponentProps<typeof GlassSwitch>, "theme" | "color" | "label"> & {
  /** What the switch turns on; required, it is the switch's accessible name. */
  readonly label: string;
};

/** An on/off switch with a glass knob. The track is cream while on. */
export function Toggle(props: Readonly<ToggleProps>) {
  return <GlassSwitch theme="dark" color="#f0efea" {...props} />;
}
