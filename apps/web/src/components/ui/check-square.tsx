import type { JSX, ReactNode } from "react";

const MARK_STYLE = {
  checked: "border-primary bg-primary",
  unchecked: "border-line bg-field",
  pending: "border-primary bg-field",
  unadded: "border-dashed border-line bg-transparent",
  untracked: "border-line bg-transparent opacity-40",
};

function CheckSquare({
  mark,
  compact = false,
  className = "",
  children,
}: {
  readonly mark: keyof typeof MARK_STYLE;
  readonly compact?: boolean;
  readonly className?: string;
  readonly children?: ReactNode;
}): JSX.Element {
  let size = "size-6.5 border-2";
  if (compact === true) {
    size = "size-5 border";
  }
  return (
    <span
      className={`grid shrink-0 place-items-center rounded-control text-on-primary ${size} ${MARK_STYLE[mark]} ${className}`}
    >
      {children}
    </span>
  );
}

export { CheckSquare };
