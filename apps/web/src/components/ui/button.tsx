"use client";

import { Slot } from "radix-ui";
import type { ComponentProps, JSX } from "react";
import { extendTailwindMerge } from "tailwind-merge";
import { Icon } from "@/components/ui/icon.tsx";
import { useHydrated } from "@/components/use-hydrated.ts";

// How much a button stands out: the page's or form's main action, another
// action beside it, or a small action inside a list or form. A main action
// that removes something for good is danger instead of primary. A row is
// one full-width action in a panel's group of rows (.panel-rows). An outline
// keeps the surface behind the button visible.
type ButtonVariant =
  | "primary"
  | "secondary"
  | "outline"
  | "quiet"
  | "icon"
  | "danger"
  | "quiet-danger"
  | "row";

const FILLED_ACTION_STATES =
  "not-disabled:not-aria-busy:hover:underline not-disabled:not-aria-busy:hover:underline-offset-4 not-disabled:not-aria-busy:hover:shadow-action-hover not-disabled:not-aria-busy:active:inset-shadow-action-pressed";
const BUSY_ACTION =
  "aria-busy:border-dashed aria-busy:opacity-100 aria-busy:before:size-4 aria-busy:before:shrink-0 aria-busy:before:rounded-full aria-busy:before:border-2 aria-busy:before:border-current aria-busy:before:border-t-transparent";
const BUTTON_STATES =
  "disabled:cursor-not-allowed disabled:opacity-55 disabled:shadow-none focus-visible:outline-2 focus-visible:outline-dashed focus-visible:outline-focus";
const ACTION =
  "inline-flex min-h-(--target-size) min-w-(--target-size) max-w-full items-center gap-2 wrap-anywhere rounded-action border-(length:--action-line-width) border-solid py-2 text-center font-action font-semibold text-base leading-tight focus-visible:outline-offset-(--focus-offset)";
const FILLED_ACTION = `${ACTION} justify-center px-3.5 ${FILLED_ACTION_STATES} ${BUSY_ACTION}`;
const QUIET_ACTION = `${ACTION} justify-start border-transparent bg-transparent px-2 underline underline-offset-4 not-disabled:hover:decoration-(length:--line-width) has-[>.icon:only-child]:justify-center has-[>.icon:only-child]:no-underline ${BUSY_ACTION}`;
const mergeButtonClasses = extendTailwindMerge({
  extend: { theme: { radius: ["action", "box", "control"] } },
});

const VARIANT_CLASSES: Readonly<Record<ButtonVariant, string>> = {
  primary: `button-primary border-action-fill bg-action-fill text-on-action ${FILLED_ACTION}`,
  secondary: `button-secondary border-line bg-action-paper text-action-ink aria-pressed:border-primary aria-pressed:bg-primary/10 aria-pressed:text-primary ${FILLED_ACTION}`,
  outline: `button-secondary border-line bg-transparent text-primary ${FILLED_ACTION}`,
  quiet: `button-quiet text-action-ink ${QUIET_ACTION}`,
  icon: `button-quiet shrink-0 text-muted hover:text-foreground hover:no-underline ${QUIET_ACTION}`,
  danger: `button-danger border-danger bg-danger text-on-danger ${FILLED_ACTION}`,
  "quiet-danger": `button-quiet-danger text-danger ${QUIET_ACTION}`,
  row: "button-row flex min-h-(--target-size) w-full items-center gap-2.5 wrap-anywhere border-0 bg-transparent px-3 py-2 text-start font-action text-action-ink text-base leading-tight not-disabled:hover:bg-field not-disabled:hover:underline not-disabled:hover:underline-offset-4 focus-visible:outline-offset-(--row-focus-offset)",
};

type ButtonProps = ComponentProps<"button"> & {
  readonly variant?: ButtonVariant;
  // Style the one child element (such as a Link) as the button, instead of
  // rendering a <button>: a link that looks like a button stays a link.
  readonly asChild?: boolean;
};

// A button in one of the site's variants. It is type="button" unless told
// otherwise, so it never submits a form by accident. A type="button" button
// works only through its handlers, so it is disabled until the page has
// hydrated them: it never takes a click it would drop. A submit button
// works without them. className adds layout utilities (such as
// self-start); the look comes from the variant.
function Button({
  variant = "primary",
  asChild,
  className = "",
  type = "button",
  ...props
}: ButtonProps): JSX.Element {
  const isHydrated = useHydrated();
  const classes = mergeButtonClasses(
    BUTTON_STATES,
    VARIANT_CLASSES[variant],
    className,
  );
  if (asChild === true) {
    return <Slot.Root className={classes} data-button={variant} {...props} />;
  }
  const needsHandlers = type === "button" && !isHydrated;
  // It is enabled once hydrated (data-settling).
  let settling: "" | undefined;
  if (needsHandlers) {
    settling = "";
  }
  return (
    <button
      className={classes}
      data-button={variant}
      type={type}
      {...props}
      data-settling={settling}
      disabled={props.disabled === true || needsHandlers}
    />
  );
}

// An inline action that adds a row to a list or form.
function AddRowButton({
  children,
  className = "",
  ...props
}: Omit<ButtonProps, "asChild" | "variant">): JSX.Element {
  return (
    <Button
      {...props}
      className={`gap-3 px-3 hover:bg-field/60 ${className}`}
      variant="quiet"
    >
      <Icon name="plus" />
      {children}
    </Button>
  );
}

function SettingsButton({
  label,
  ...props
}: Omit<ButtonProps, "asChild" | "variant" | "children"> & {
  readonly label: string;
}): JSX.Element {
  return (
    <Button
      {...props}
      variant="quiet"
      className="shrink-0 px-0 aria-expanded:bg-field aria-expanded:text-primary"
      aria-label={label}
      title={label}
    >
      <Icon name="settings" />
    </Button>
  );
}

export { AddRowButton, Button, SettingsButton };
