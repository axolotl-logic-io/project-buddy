import type { JSX } from "react";
import { CheckSquare } from "@/components/ui/check-square.tsx";
import { Icon } from "@/components/ui/icon.tsx";

// A task's checkbox: the same square as a streak's day on Home, filled and
// checked when the task is checked off. The native checkbox covers the
// whole target, unseen, so it keeps its role, label and keyboard use. id
// lets a <label> around the task's text name it.
function TaskCheck({
  id,
  checked,
  onChange,
  label,
  disabled = false,
}: {
  readonly id?: string;
  readonly checked: boolean;
  readonly onChange: (() => void) | undefined;
  readonly label?: string | undefined;
  readonly disabled?: boolean;
}): JSX.Element {
  let mark: JSX.Element | undefined;
  let appearance: "checked" | "unchecked" = "unchecked";
  if (checked) {
    mark = <Icon name="check" />;
    appearance = "checked";
  }
  return (
    <span className="task-check group/task relative grid size-(--target-size) shrink-0 place-items-center has-disabled:opacity-60 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-focus has-[:focus-visible]:-outline-offset-(--focus-offset)">
      <input
        aria-label={label}
        checked={checked}
        disabled={disabled}
        id={id}
        onChange={onChange}
        className="absolute inset-0 m-0 size-full cursor-pointer appearance-none opacity-0 disabled:cursor-not-allowed"
        type="checkbox"
      />
      <CheckSquare
        mark={appearance}
        className="group-has-[:enabled:hover]/task:border-primary"
      >
        {mark}
      </CheckSquare>
    </span>
  );
}

export { TaskCheck };
