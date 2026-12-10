import type { ComponentPropsWithoutRef, JSX } from "react";

type CardProps = ComponentPropsWithoutRef<"section"> & {
  readonly as?: "div" | "section";
};

// A bordered surface for a section or a group within one.
function Card({
  as: Element = "section",
  className = "",
  ...props
}: CardProps): JSX.Element {
  return <Element {...props} className={`content-card ${className}`} />;
}

export { Card };
