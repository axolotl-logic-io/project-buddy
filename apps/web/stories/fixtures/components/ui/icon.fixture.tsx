import type { JSX } from "react";
import { Icon } from "@/shared/presentation/ui/icon.tsx";

const ICON_LABEL = "Tasks";

const SYMBOLS = [
  { name: "checklist", label: ICON_LABEL },
  { name: "pencil", label: "Edit" },
] as const;

const NEXT_CONTROL = "Next";
function iconFixture(): JSX.Element {
  return (
    <div>
      {SYMBOLS.map(({ name, label }) => (
        <button key={name} type="button" className="flex items-start gap-2">
          <Icon name={name} />
          {label}
        </button>
      ))}
      <button type="button">{NEXT_CONTROL}</button>
    </div>
  );
}

export { ICON_LABEL, iconFixture, NEXT_CONTROL, SYMBOLS };
