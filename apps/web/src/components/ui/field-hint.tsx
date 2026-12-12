import type { ComponentProps, JSX } from "react";

function FieldHint({
  as: Element = "p",
  className = "",
  ...props
}: ComponentProps<"p"> & { readonly as?: "p" | "figcaption" }): JSX.Element {
  return <Element {...props} className={`text-muted text-sm ${className}`} />;
}

export { FieldHint };
