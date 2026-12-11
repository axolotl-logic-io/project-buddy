import type { JSX, ReactNode } from "react";

export function SectionLabel({
  as: Tag = "span",
  children,
}: {
  readonly as?: "h2" | "p" | "span";
  readonly children: ReactNode;
}): JSX.Element {
  return (
    <Tag className="label-caps label-case font-(family-name:--label-font) text-(color:--label-ink) shrink-0 font-semibold text-sm tracking-(--label-tracking)">
      {children}
    </Tag>
  );
}
