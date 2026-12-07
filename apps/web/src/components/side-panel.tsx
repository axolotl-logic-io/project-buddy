"use client";

import {
  type JSX,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
  type RefObject,
  type SyntheticEvent,
  useCallback,
  useId,
  useLayoutEffect,
  useRef,
} from "react";
import { createPortal } from "react-dom";
import { slideFromNow } from "@/components/panel-slide.ts";
import { Button } from "@/components/ui/button.tsx";
import { Icon } from "@/components/ui/icon.tsx";
import { useSettling } from "@/components/use-hydrated.ts";

const PANEL_CONTROLS = "button, a[href], input, select, textarea, [tabindex]";

// Native dialogs can send the last Tab to the document body.
function containDrawerFocus(event: KeyboardEvent<HTMLDialogElement>): void {
  if (event.key !== "Tab" || !event.currentTarget.matches(":modal")) {
    return;
  }
  const controls = [
    ...event.currentTarget.querySelectorAll<HTMLElement>(PANEL_CONTROLS),
  ].filter(
    (control) =>
      control.tabIndex >= 0 &&
      !control.matches(":disabled") &&
      control.getClientRects().length > 0 &&
      getComputedStyle(control).visibility === "visible",
  );
  const first = controls.at(0);
  const last = controls.at(-1);
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last?.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first?.focus();
  }
}

function onBackdrop(event: MouseEvent<HTMLDialogElement>): boolean {
  const dialog = event.currentTarget;
  if (event.target !== dialog || !dialog.matches(":modal")) {
    return false;
  }
  const { left, right, top, bottom } = dialog.getBoundingClientRect();
  return (
    event.clientX < left ||
    event.clientX > right ||
    event.clientY < top ||
    event.clientY > bottom
  );
}

type IconName = Parameters<typeof Icon>[0]["name"];

// A controlled side panel, which opens like a drawer: a tab at the screen's
// edge opens it, and the open panel carries the same tab out on its inner
// edge, where it closes it. The caller places the panel and decides when it
// opens. The shell owns the dialog, the tabs, motion and keyboard focus.
// Its heading shows title, when there is one, and is otherwise an empty
// strip; the panel is then named by openLabel.
function SidePanel({
  children,
  className,
  dialogRef,
  triggerClassName,
  triggerHost,
  side,
  title,
  headingIcon,
  label,
  openLabel,
  closeLabel,
  open,
  wide,
  onOpenChange,
}: {
  readonly children: ReactNode;
  readonly className: string;
  readonly dialogRef: RefObject<HTMLDialogElement | null>;
  readonly triggerClassName: string;
  readonly triggerHost?: HTMLElement | null;
  readonly side: "left" | "right";
  readonly title?: string;
  readonly headingIcon?: IconName | undefined;
  readonly label?: string;
  readonly openLabel: string;
  readonly closeLabel: string;
  readonly open: boolean;
  readonly wide: boolean;
  readonly onOpenChange: (open: boolean) => void;
}): JSX.Element {
  const settling = useSettling();
  const panelId = useId();
  const closeId = `${panelId}-close`;
  const titleId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const focusOnChangeRef = useRef<"trigger" | "close" | undefined>(undefined);
  const activeRef = useRef<boolean>(false);

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    activeRef.current = true;
    // Next can hide a kept page. Release its modal before the next page shows.
    return (): void => {
      activeRef.current = false;
      dialog?.close();
    };
  }, [dialogRef]);

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (dialog === null) {
      return;
    }
    if (!open) {
      const focusInside = dialog.contains(document.activeElement);
      if (dialog.open) {
        dialog.close();
      }
      if (focusInside || focusOnChangeRef.current === "trigger") {
        triggerRef.current?.focus({ preventScroll: true });
      }
      focusOnChangeRef.current = undefined;
      return;
    }

    const modal = dialog.matches(":modal");
    if (wide && modal) {
      dialog.close();
    }
    if (wide) {
      // A dock restored on arrival leaves focus wherever the page put it.
      dialog.setAttribute("open", "");
      if (focusOnChangeRef.current === "close") {
        closeRef.current?.focus({ preventScroll: true });
      }
    } else if (!modal) {
      if (dialog.open) {
        dialog.close();
      }
      dialog.showModal();
      closeRef.current?.focus({ preventScroll: true });
    }
    focusOnChangeRef.current = undefined;
  }, [dialogRef, open, wide]);

  const expand = useCallback((): void => {
    triggerRef.current?.focus({ preventScroll: true });
    focusOnChangeRef.current = "close";
    slideFromNow(dialogRef.current);
    onOpenChange(true);
  }, [dialogRef, onOpenChange]);
  const collapse = useCallback((): void => {
    focusOnChangeRef.current = "trigger";
    slideFromNow(dialogRef.current);
    onOpenChange(false);
  }, [dialogRef, onOpenChange]);
  const cancel = useCallback(
    (event: SyntheticEvent<HTMLDialogElement>): void => {
      if (event.target === event.currentTarget) {
        event.preventDefault();
        collapse();
      }
    },
    [collapse],
  );
  const closeFromBackdrop = useCallback(
    (event: MouseEvent<HTMLDialogElement>): void => {
      if (onBackdrop(event)) {
        collapse();
      }
    },
    [collapse],
  );
  const closeFromHeading = useCallback(
    (event: MouseEvent<HTMLLabelElement>): void => {
      // Native label activation can focus the close button during its slide
      // out, after the panel has returned focus to the opening toggle.
      event.preventDefault();
      collapse();
    },
    [collapse],
  );

  // Links and Quick Add can close the dialog before their next action.
  const syncClosed = useCallback(
    (event: SyntheticEvent<HTMLDialogElement>): void => {
      if (
        activeRef.current &&
        open &&
        event.target === event.currentTarget &&
        !event.currentTarget.open
      ) {
        onOpenChange(false);
      }
    },
    [onOpenChange, open],
  );

  let icon: IconName = "sidebar";
  if (side === "left") {
    icon = "site-panel";
  }

  const trigger = (
    <Button
      ref={triggerRef}
      aria-controls={panelId}
      aria-expanded={open}
      aria-label={openLabel}
      className={`panel-toggle panel-edge-tab side-panel-trigger ${triggerClassName}`}
      data-side={side}
      onClick={expand}
      title={openLabel}
      variant="quiet"
    >
      <Icon name={icon} />
    </Button>
  );
  let control = trigger;
  if (triggerHost) {
    control = createPortal(trigger, triggerHost);
  }

  let Body: "div" | "aside" = "div";
  let name = label;
  let labelledBy: string | undefined;
  if (label !== undefined) {
    Body = "aside";
  } else if (title === undefined) {
    name = openLabel;
  } else {
    labelledBy = titleId;
  }
  return (
    <>
      {control}
      <dialog
        aria-label={name}
        aria-labelledby={labelledBy}
        className={`side-panel ${className}`}
        closedby="closerequest"
        data-side={side}
        data-settling={settling}
        id={panelId}
        onCancel={cancel}
        onClick={closeFromBackdrop}
        onClose={syncClosed}
        onKeyDown={containDrawerFocus}
        ref={dialogRef}
      >
        {/* The handle: the open panel's tab, out past its inner edge. It
            stands where the trigger stood as the panel slides, so the user
            pulls the drawer out by it and pushes it back. */}
        <Button
          aria-controls={panelId}
          aria-expanded={open}
          aria-label={closeLabel}
          className="panel-toggle panel-edge-tab side-panel-close"
          data-side={side}
          id={closeId}
          onClick={collapse}
          ref={closeRef}
          title={closeLabel}
          variant="quiet"
        >
          <Icon name={icon} />
        </Button>
        <Body className="side-panel-body" aria-label={label}>
          <div className="side-panel-heading">
            <label
              aria-hidden="true"
              className="side-panel-heading-target"
              htmlFor={closeId}
              onClick={closeFromHeading}
            >
              <span className="sr-only">{closeLabel}</span>
            </label>
            {title !== undefined && (
              <h2 className="header-title" id={titleId}>
                {headingIcon !== undefined && (
                  <Icon name={headingIcon} className="text-primary" />
                )}
                <span className="truncate">{title}</span>
              </h2>
            )}
          </div>
          {children}
        </Body>
      </dialog>
    </>
  );
}

export { SidePanel };
