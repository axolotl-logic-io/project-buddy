import type { JSX, ReactNode } from "react";

export function Seal({
  compact = false,
  className = "",
  children,
}: {
  readonly compact?: boolean;
  readonly className?: string;
  readonly children: ReactNode;
}): JSX.Element {
  let size = "size-8.5 text-seal";
  if (compact === true) {
    size = "size-6 text-sm";
  }
  return (
    <span
      className={`font-(family-name:--initial-font) grid shrink-0 place-items-center rounded-full bg-header-ink text-header-gold leading-none ${size} ${className}`}
      aria-hidden="true"
    >
      {children}
    </span>
  );
}
