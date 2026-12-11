import type { JSX, ReactNode } from "react";

const CHANGE_TONE: Readonly<Record<ChangeKind, string>> = {
  damage: "text-health",
  "at-stake": "text-health",
  healing: "text-heal",
  experience: "text-experience",
  none: "text-muted",
};

function HealthChange({
  as: Tag = "span",
  children,
  kind,
}: {
  readonly as?: "span" | "li";
  readonly children: ReactNode;
  readonly kind: ChangeKind;
}): JSX.Element {
  return (
    <Tag
      className={`whitespace-nowrap font-bold tabular-nums ${CHANGE_TONE[kind]}`}
      data-kind={kind}
    >
      {children}
    </Tag>
  );
}

export type ChangeKind =
  | "damage"
  | "healing"
  | "experience"
  | "at-stake"
  | "none";

export { HealthChange };
