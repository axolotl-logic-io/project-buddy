import type { JSX, ReactNode } from "react";

export function PanelLabel({
  as: Tag = "p",
  id,
  children,
}: {
  readonly as?: "legend" | "p";
  readonly id?: string;
  readonly children: ReactNode;
}): JSX.Element {
  return (
    <Tag
      className="panel-label-case px-2 pt-2 pb-1 font-heading text-muted text-xs tracking-(--panel-label-tracking)"
      id={id}
    >
      {children}
    </Tag>
  );
}

export function PanelRule(): JSX.Element {
  return (
    <hr className="bg-(image:--panel-separator) mx-1 my-2 h-(--panel-separator-size) border-0" />
  );
}

export function PanelRows({
  children,
}: {
  readonly children: ReactNode;
}): JSX.Element {
  return (
    <div className="overflow-hidden rounded-control border border-line bg-action-paper [&>[data-button=row]~[data-button=row]]:border-line [&>[data-button=row]~[data-button=row]]:border-t">
      {children}
    </div>
  );
}
