"use client";

import { AlertDialog, Dialog } from "radix-ui";
import type { ComponentProps, JSX } from "react";
import { FRAME_CLASSES } from "@/components/ui/frame-classes.ts";
import { FrameCorners } from "@/components/ui/frame-corners.tsx";

const DIALOG_APPEARANCE =
  "data-[state=closed]:motion-safe:animate-pop-out data-[state=open]:motion-safe:animate-pop-in";
const DIALOG_LAYOUT =
  "fixed left-1/2 z-50 flex -translate-x-1/2 flex-col gap-3 overflow-y-auto bg-surface p-5 has-[>[data-dialog-steps]]:scroll-pb-two-targets sm:p-6";
const CENTERED_DIALOG =
  "top-1/2 max-h-dialog-viewport-height w-dialog-viewport-width -translate-y-1/2 rounded-(--frame-radius)";
const BOTTOM_SHEET =
  "bottom-(--keyboard-inset) max-h-dialog-sheet-height w-full rounded-t-box pb-dialog-sheet-bottom sm:top-1/2 sm:bottom-auto sm:w-dialog-viewport-width sm:-translate-y-1/2 sm:rounded-box sm:pb-dialog-sheet-bottom";

function DialogShade({
  confirm,
  light,
}: {
  readonly confirm?: boolean;
  readonly light?: boolean | undefined;
}): JSX.Element {
  let background = "bg-background/85";
  if (light === true) {
    background = "bg-background/60";
  }
  const className = `fixed inset-0 z-40 ${background} ${DIALOG_APPEARANCE}`;
  if (confirm === true) {
    return <AlertDialog.Overlay className={className} data-dialog-shade="" />;
  }
  return <Dialog.Overlay className={className} data-dialog-shade="" />;
}

type DialogSurfaceProps = (
  | (Omit<ComponentProps<typeof Dialog.Content>, "asChild"> & {
      readonly kind?: "dialog";
    })
  | (Omit<ComponentProps<typeof AlertDialog.Content>, "asChild"> & {
      readonly kind: "confirm";
    })
  | (ComponentProps<"dialog"> & { readonly kind: "native" })
) & { readonly wide?: boolean; readonly sheet?: boolean | undefined };

// The same frame serves ordinary modals, confirmations and native dialogs,
// while each kind keeps its own focus and dismissal behavior.
function DialogSurface(props: DialogSurfaceProps): JSX.Element {
  const { wide, sheet, className = "" } = props;
  let width = "max-w-md";
  if (wide === true) {
    width = "max-w-5xl";
  }
  let position = CENTERED_DIALOG;
  if (sheet === true) {
    position = BOTTOM_SHEET;
  }
  const layout = `${DIALOG_LAYOUT} ${FRAME_CLASSES} frame-corners-dialog ${position} ${width} ${className}`;
  const contents = (
    <>
      <FrameCorners />
      {props.children}
    </>
  );
  if (props.kind === "native") {
    const { kind: _kind, wide: _wide, sheet: _sheet, ...dialog } = props;
    return (
      <dialog
        {...dialog}
        className={`${layout} not-open:hidden backdrop:bg-background/85 [:root:has(&:modal)]:overflow-hidden`}
        data-surface="dialog"
      >
        {contents}
      </dialog>
    );
  }
  if (props.kind === "confirm") {
    const { kind: _kind, wide: _wide, sheet: _sheet, ...dialog } = props;
    return (
      <AlertDialog.Content
        {...dialog}
        className={`${layout} ${DIALOG_APPEARANCE}`}
        data-surface="dialog"
      >
        {contents}
      </AlertDialog.Content>
    );
  }
  const { kind: _kind, wide: _wide, sheet: _sheet, ...dialog } = props;
  return (
    <Dialog.Content
      {...dialog}
      className={`${layout} ${DIALOG_APPEARANCE}`}
      data-surface="dialog"
    >
      {contents}
    </Dialog.Content>
  );
}

export { DialogShade, DialogSurface };
