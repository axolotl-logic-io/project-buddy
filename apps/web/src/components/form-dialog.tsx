"use client";

import { Dialog } from "radix-ui";
import type { FocusEvent, JSX, ReactNode } from "react";
import { Button } from "@/components/ui/button.tsx";
import { DialogShade, DialogSurface } from "@/components/ui/dialog-surface.tsx";
import { Icon } from "@/components/ui/icon.tsx";
import { Heading } from "@/components/ui/typography.tsx";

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

// An expanded combobox or an open note field handles Escape itself.
function keepDialogForField(event: KeyboardEvent): void {
  const { target } = event;
  if (
    target instanceof HTMLElement &&
    (target.hasAttribute("data-note-field") ||
      (target.getAttribute("role") === "combobox" &&
        target.getAttribute("aria-expanded") === "true"))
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
  lightShade,
  sheet,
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
  lightShade?: boolean;
  sheet?: boolean;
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
        <DialogShade light={lightShade} />
        <DialogSurface
          aria-describedby={descriptionId}
          className={className}
          sheet={sheet}
          onFocusCapture={revealFocusedControl}
          onEscapeKeyDown={keepDialogForField}
          onOpenAutoFocus={onOpenAutoFocus}
          onCloseAutoFocus={onCloseAutoFocus}
        >
          <div className="flex items-center justify-between gap-3">
            <Dialog.Title asChild={true}>
              <Heading>{title}</Heading>
            </Dialog.Title>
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
        </DialogSurface>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
