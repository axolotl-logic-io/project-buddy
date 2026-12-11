"use client";

import { Dialog } from "radix-ui";
import type { FocusEvent, JSX, ReactNode } from "react";
import { Button } from "@/components/ui/button.tsx";
import { FrameCorners } from "@/components/ui/frame-corners.tsx";
import { Icon } from "@/components/ui/icon.tsx";

// Radix wraps focus with preventScroll. Reveal controls inside this panel
// without moving focus or changing the browser's selection in a field.
function revealFocusedControl(event: FocusEvent<HTMLDivElement>): void {
  const { target, currentTarget } = event;
  if (target instanceof HTMLElement && currentTarget.contains(target)) {
    target.scrollIntoView({
      block: "nearest",
      inline: "nearest",
      behavior: "instant",
    });
  }
}

// An open combobox inside the dialog handles Escape before the dialog closes.
function keepDialogForCombobox(event: KeyboardEvent): void {
  const { target } = event;
  if (
    target instanceof HTMLElement &&
    target.getAttribute("role") === "combobox" &&
    target.getAttribute("aria-expanded") === "true"
  ) {
    event.preventDefault();
  }
}

// A modal form with a supplied trigger or a button named by the title.
// Focus stays inside while open and returns to the trigger on close.
// With a null trigger, callers control open and can place focus using
// onOpenAutoFocus and onCloseAutoFocus.
export function FormDialog({
  title,
  className = "",
  overlayClassName = "",
  descriptionId,
  closeLabel,
  closeDisabled,
  children,
  trigger,
  portalContainer,
  open,
  onOpenChange,
  onOpenAutoFocus,
  onCloseAutoFocus,
}: {
  title: string;
  className?: string;
  overlayClassName?: string;
  descriptionId?: string;
  closeLabel: string;
  closeDisabled?: boolean;
  children: ReactNode;
  trigger?: ReactNode | null;
  portalContainer?: HTMLElement | undefined;
  open?: boolean | undefined;
  onOpenChange?: ((open: boolean) => void) | undefined;
  onOpenAutoFocus?: ((event: Event) => void) | undefined;
  onCloseAutoFocus?: ((event: Event) => void) | undefined;
}): JSX.Element {
  let triggerButton = trigger;
  if (triggerButton === undefined) {
    triggerButton = (
      <Button className="self-start">
        <Icon name="plus" />
        {title}
      </Button>
    );
  }
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      {triggerButton !== null && (
        <Dialog.Trigger asChild={true}>{triggerButton}</Dialog.Trigger>
      )}
      <Dialog.Portal container={portalContainer}>
        <Dialog.Overlay className={`dialog-overlay ${overlayClassName}`} />
        <Dialog.Content
          aria-describedby={descriptionId}
          className={`dialog-panel ${className}`}
          onFocusCapture={revealFocusedControl}
          onEscapeKeyDown={keepDialogForCombobox}
          onOpenAutoFocus={onOpenAutoFocus}
          onCloseAutoFocus={onCloseAutoFocus}
        >
          <FrameCorners />
          <div className="flex items-center justify-between gap-3">
            <Dialog.Title className="section-heading">{title}</Dialog.Title>
            <Dialog.Close asChild={true}>
              <Button
                aria-label={closeLabel}
                disabled={closeDisabled}
                className="min-w-(--target-size)"
                variant="secondary"
              >
                <Icon name="close" />
              </Button>
            </Dialog.Close>
          </div>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
