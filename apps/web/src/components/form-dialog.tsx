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

// A supplied trigger, or a button named title, and its modal dialog with a form
// for making something new. The dialog is named by its heading, also
// title, takes focus when it opens and keeps it, and Escape, its close
// button or a click beside it closes it, returning focus to the button.
// Opening and closing it creates nothing; only the form can. With trigger
// null, the dialog has no button and opens only by open; onOpenAutoFocus
// and onCloseAutoFocus may then place focus themselves, by preventing the
// event.
export function FormDialog({
  title,
  className = "",
  overlayClassName = "",
  closeLabel,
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
  closeLabel: string;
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
          aria-describedby={undefined}
          className={`dialog-panel ${className}`}
          onFocusCapture={revealFocusedControl}
          onOpenAutoFocus={onOpenAutoFocus}
          onCloseAutoFocus={onCloseAutoFocus}
        >
          <FrameCorners />
          <div className="flex items-center justify-between gap-3">
            <Dialog.Title className="section-heading">{title}</Dialog.Title>
            <Dialog.Close asChild={true}>
              <Button
                aria-label={closeLabel}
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
