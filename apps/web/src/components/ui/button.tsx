"use client";

import { Slot } from "radix-ui";
import type { ComponentProps, JSX } from "react";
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
  | "danger"
  | "quiet-danger"
  | "row";

const FILLED_ACTION_STATES =
  "not-disabled:not-aria-busy:hover:underline not-disabled:not-aria-busy:hover:underline-offset-4 not-disabled:not-aria-busy:hover:shadow-action-hover not-disabled:not-aria-busy:active:[box-shadow:var(--action-pressed-shadow)]";
const BUSY_ACTION =
  "aria-busy:border-dashed aria-busy:opacity-100 aria-busy:before:size-4 aria-busy:before:shrink-0 aria-busy:before:rounded-full aria-busy:before:border-2 aria-busy:before:border-current aria-busy:before:border-t-transparent";

const VARIANT_CLASSES: Readonly<Record<ButtonVariant, string>> = {
  primary: `button-primary border-action-fill bg-action-fill text-on-action ${FILLED_ACTION_STATES} ${BUSY_ACTION}`,
  secondary: `button-secondary border-line bg-action-paper text-action-ink aria-pressed:border-primary aria-pressed:bg-primary/10 aria-pressed:text-primary ${FILLED_ACTION_STATES} ${BUSY_ACTION}`,
  outline: `button-secondary border-line bg-transparent text-primary ${FILLED_ACTION_STATES} ${BUSY_ACTION}`,
  quiet: `button-quiet ${BUSY_ACTION}`,
  danger: `button-danger border-danger bg-danger text-on-danger ${FILLED_ACTION_STATES} ${BUSY_ACTION}`,
  "quiet-danger": `button-quiet-danger ${BUSY_ACTION}`,
  row: "button-row",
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
  const classes = `${VARIANT_CLASSES[variant]} ${className}`;
  if (asChild === true) {
    return <Slot.Root className={classes} {...props} />;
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

export { AddRowButton, Button };
