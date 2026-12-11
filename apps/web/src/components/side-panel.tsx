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
import { Heading } from "@/components/ui/typography.tsx";
import { useSettling } from "@/components/use-hydrated.ts";

const PANEL_CONTROLS = "button, a[href], input, select, textarea, [tabindex]";
const PANEL_TAB =
  "absolute top-0 m-0 h-panel-tab-height w-panel-tab-width shrink-0 cursor-pointer justify-center rounded-none rounded-ee-box border-0 border-line border-e border-b bg-(--side-panel-surface) p-0 ps-(--line-width) text-foreground focus-visible:-outline-offset-(--focus-offset) hover:text-primary hover:no-underline data-[side=right]:rounded-ee-none data-[side=right]:rounded-es-box data-[side=right]:border-e-0 data-[side=right]:border-s data-[side=right]:ps-0 data-[side=right]:pe-(--line-width)";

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
  kind,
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
  readonly kind: "quest" | "site" | "timer";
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
      className={`${PANEL_TAB} has-[+.side-panel[open]]:invisible ${triggerClassName}`}
      data-side={side}
      data-quest-panel-toggle={kind === "quest" || undefined}
      onClick={expand}
      title={openLabel}
      variant="quiet"
    >
      <Icon name={icon} size="panel" />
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
        className={`side-panel bg-(image:--panel-decoration) motion-safe:data-slides:panel-sliding motion-safe:data-slides:not-open:panel-closing fixed start-0 end-auto top-0 m-0 h-dvh max-h-none w-side-panel max-w-none overflow-visible border-line border-e bg-(--side-panel-surface) p-0 text-foreground shadow-raised backdrop:bg-transparent data-[side=right]:start-auto data-[side=right]:end-0 data-[side=right]:border-s data-[side=right]:border-e-0 motion-safe:data-slides:not-open:data-[side=left]:translate-x-panel-left motion-safe:data-slides:not-open:data-[side=right]:translate-x-panel-right motion-safe:data-slides:not-open:invisible motion-safe:data-slides:not-open:block [:root:has(&:modal)]:overflow-hidden ${className}`}
        data-side-panel=""
        data-side-panel-kind={kind}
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
          className={`${PANEL_TAB} start-full hover-capable:panel-heading-hover:text-primary hover-capable:panel-heading-hover:no-underline data-[side=right]:start-auto data-[side=right]:end-full`}
          data-side={side}
          id={closeId}
          onClick={collapse}
          ref={closeRef}
          title={closeLabel}
          variant="quiet"
        >
          <Icon name={icon} size="panel" />
        </Button>
        <Body
          className="flex h-full flex-col gap-1 overflow-y-auto overscroll-contain px-(--header-gutter) pb-3"
          aria-label={label}
          data-side-panel-body=""
        >
          <div
            className="sticky top-0 z-10 -mx-(--header-gutter) flex min-h-panel-tab-height items-center gap-4 border-line border-b bg-(--side-panel-surface) px-(--header-gutter)"
            data-side-panel-heading=""
          >
            <label
              aria-hidden="true"
              className="absolute inset-0 -bottom-(--line-width) -z-1 cursor-pointer"
              data-side-panel-heading-target=""
              htmlFor={closeId}
              onClick={closeFromHeading}
            >
              <span className="sr-only">{closeLabel}</span>
            </label>
            {title !== undefined && (
              <Heading
                className="pointer-events-none flex min-w-0 flex-1 items-center gap-2"
                size="header"
                id={titleId}
              >
                {headingIcon !== undefined && (
                  <Icon name={headingIcon} className="text-primary" />
                )}
                <span className="truncate">{title}</span>
              </Heading>
            )}
          </div>
          {children}
        </Body>
      </dialog>
    </>
  );
}

export { SidePanel };
