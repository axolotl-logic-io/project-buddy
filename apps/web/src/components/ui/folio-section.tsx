import type { ComponentProps, JSX, ReactNode } from "react";

export function FolioSection({
  container = false,
  className = "",
  ...props
}: ComponentProps<"section"> & { readonly container?: boolean }): JSX.Element {
  let layout = "flex min-w-0 flex-col gap-3";
  if (container === true) {
    layout += " @container";
  }
  return <section {...props} className={`${layout} ${className}`} />;
}

export function FolioSectionHeading({
  id,
  children,
}: {
  readonly id: string;
  readonly children: ReactNode;
}): JSX.Element {
  return (
    <h3
      className="font-heading font-semibold text-muted text-sm uppercase tracking-wider"
      id={id}
    >
      {children}
    </h3>
  );
}
