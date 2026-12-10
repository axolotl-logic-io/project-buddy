import type { ComponentPropsWithRef, JSX } from "react";

type CardProps =
  | (ComponentPropsWithRef<"section"> & { readonly as?: "section" })
  | (ComponentPropsWithRef<"div"> & { readonly as: "div" });

// A bordered surface for a section or a group within one.
function Card(props: CardProps): JSX.Element {
  if (props.as === "div") {
    const { as: _as, className = "", ...attributes } = props;
    return <div {...attributes} className={`content-card ${className}`} />;
  }
  const { as: _as, className = "", ...attributes } = props;
  return <section {...attributes} className={`content-card ${className}`} />;
}

export { Card };
