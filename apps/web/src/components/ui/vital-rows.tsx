import type { JSX, ReactNode } from "react";

export function VitalRows({
  children,
  compact = false,
}: {
  readonly children: ReactNode;
  readonly compact?: boolean;
}): JSX.Element {
  let gap = "";
  if (compact === true) {
    gap = "@max-fight-progress:gap-x-2";
  }
  return (
    <div
      className={`grid grid-cols-control-row items-center gap-x-3.5 gap-y-2 ${gap}`}
    >
      {children}
    </div>
  );
}

export function VitalLabel({
  children,
  compact = false,
}: {
  readonly children: ReactNode;
  readonly compact?: boolean;
}): JSX.Element {
  let size = "";
  if (compact === true) {
    size = "@max-fight-progress:gap-1 @max-fight-progress:text-sm";
  }
  return (
    <span
      className={`flex items-center gap-2 whitespace-nowrap font-heading text-quest-title ${size}`}
    >
      {children}
    </span>
  );
}

export function VitalValue({
  children,
}: {
  readonly children: ReactNode;
}): JSX.Element {
  return (
    <span className="whitespace-nowrap text-end text-sm tabular-nums">
      {children}
    </span>
  );
}
