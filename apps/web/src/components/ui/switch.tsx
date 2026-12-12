import type { ComponentProps, JSX } from "react";

// A two-state setting with the browser's checkbox keyboard and label behavior.
function Switch({
  checked,
  className = "",
  ...props
}: Omit<
  ComponentProps<"input">,
  "type" | "role" | "aria-checked" | "checked" | "defaultChecked"
> & {
  readonly checked: boolean;
}): JSX.Element {
  return (
    <input
      {...props}
      aria-checked={checked}
      checked={checked}
      className={`border-(length:--line-width) m-0 h-6 w-11 shrink-0 cursor-pointer appearance-none rounded-full border-line border-solid bg-field bg-left bg-size-(--background-size-switch-knob) bg-switch-knob bg-no-repeat text-muted checked:border-accent checked:bg-accent checked:bg-right checked:text-on-accent focus-visible:outline-dashed focus-visible:outline-2 focus-visible:outline-focus focus-visible:outline-offset-(--focus-offset) motion-safe:transition-switch motion-safe:duration-120 motion-safe:ease-out forced-colors:text-system-ink forced-colors:checked:bg-system-highlight forced-colors:checked:text-system-highlight-text ${className}`}
      role="switch"
      type="checkbox"
    />
  );
}

export { Switch };
