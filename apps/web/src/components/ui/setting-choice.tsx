import { type ChangeEventHandler, type JSX, useId } from "react";
import { FieldHint } from "./field-hint.tsx";
import { Switch } from "./switch.tsx";

function SettingChoice({
  name,
  label,
  hint,
  checked,
  onChange,
  kind,
  framed = false,
}: {
  readonly name: string;
  readonly label: string;
  readonly hint: string;
  readonly checked: boolean;
  readonly onChange?: ChangeEventHandler<HTMLInputElement>;
  readonly kind: "checkbox" | "switch";
  readonly framed?: boolean;
}): JSX.Element {
  const id = useId();
  const hintId = `${id}-hint`;
  let layout = "gap-2";
  let hintClass = "";
  if (kind === "switch") {
    layout = "justify-between gap-3";
  }
  if (framed === true) {
    layout +=
      " rounded-control border-(length:--line-width) border-solid border-line bg-action-paper px-3 py-2 font-action";
    hintClass = "px-2 pt-1";
  }

  return (
    <div>
      <label
        className={`flex min-h-(--target-size) cursor-pointer items-center ${layout}`}
        htmlFor={id}
      >
        {kind === "checkbox" && (
          <input
            aria-describedby={hintId}
            className="m-0 size-6 shrink-0 cursor-pointer accent-accent"
            defaultChecked={checked}
            id={id}
            name={name}
            type="checkbox"
          />
        )}
        <span>{label}</span>
        {kind === "switch" && (
          <Switch
            aria-describedby={hintId}
            checked={checked}
            id={id}
            name={name}
            onChange={onChange}
          />
        )}
      </label>
      <FieldHint className={hintClass} id={hintId}>
        {hint}
      </FieldHint>
    </div>
  );
}

export { SettingChoice };
