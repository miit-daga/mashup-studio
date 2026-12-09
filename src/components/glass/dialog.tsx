import type { ComponentProps } from "react";
import {
  GlassDialog,
  GlassDialogClose,
  GlassDialogContent,
  GlassDialogDescription,
  GlassDialogFooter,
  GlassDialogTitle,
} from "@/components/liquid-glass/glass-dialog";
import { FOCUS_RING, WARM_OVERLAY } from "./look";

/**
 * A modal dialog: the page dims and goes inert, focus moves in and returns to the trigger on
 * close, Escape and a press outside close it. Open it from state (`open`, `onOpenChange`) or
 * from a controller; see the usage note in CONTRIBUTING.md.
 */
export const Dialog = GlassDialog;
export const DialogTitle = GlassDialogTitle;
export const DialogDescription = GlassDialogDescription;
export const DialogFooter = GlassDialogFooter;

export type DialogContentProps = Omit<
  ComponentProps<typeof GlassDialogContent>,
  "tint" | "blur" | "optics" | "dim"
>;

/** The dialog's glass pane, frosted over the dimmed page. */
export function DialogContent(props: Readonly<DialogContentProps>) {
  return <GlassDialogContent optics={WARM_OVERLAY} {...props} />;
}

export type DialogActionProps = Omit<
  ComponentProps<typeof GlassDialogClose>,
  "variant" | "className"
> & {
  /** The dialog's main answer (cream). Every other answer, Cancel included, stays quiet. */
  readonly primary?: boolean;
};

const PRIMARY = "bg-cream! text-ground! hover:bg-cream-hover!";

/** An answer that closes the dialog. Name it with a verb for what it does, and Cancel for the way out. */
export function DialogAction({ primary = false, ...rest }: Readonly<DialogActionProps>) {
  return (
    <GlassDialogClose
      variant="quiet"
      className={`${primary ? PRIMARY : ""} ${FOCUS_RING}`}
      {...rest}
    />
  );
}
