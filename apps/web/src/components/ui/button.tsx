"use client";

import { Slot } from "radix-ui";
import type { ComponentProps, JSX } from "react";
import { useHydrated } from "@/components/use-hydrated.ts";

// How much a button stands out: the page's or form's main action, another
// action beside it, or a small action inside a list or form. A main action
// that removes something for good is danger instead of primary. A row is
// one full-width action in a panel's group of rows (.panel-rows).
type ButtonVariant =
  | "primary"
  | "secondary"
  | "quiet"
  | "danger"
  | "quiet-danger"
  | "row";

const VARIANT_ROLES: Readonly<Record<ButtonVariant, string>> = {
  primary: "button-primary",
  secondary: "button-secondary",
  quiet: "button-quiet",
  danger: "button-danger",
  "quiet-danger": "button-quiet-danger",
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
export function Button({
  variant = "primary",
  asChild,
  className = "",
  type = "button",
  ...props
}: ButtonProps): JSX.Element {
  const isHydrated = useHydrated();
  const classes = `${VARIANT_ROLES[variant]} ${className}`;
  if (asChild === true) {
    return <Slot.Root className={classes} {...props} />;
  }
  const needsHandlers = type === "button" && !isHydrated;
  // It is enabled once hydrated (SETTLING_ATTRIBUTE).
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
