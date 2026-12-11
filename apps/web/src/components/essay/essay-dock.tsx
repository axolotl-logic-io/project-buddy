import type { JSX, ReactNode } from "react";

const DOCK_LAYOUT =
  "grid border-line bg-surface shadow-raised sm:static sm:flex sm:gap-2 sm:self-start";
const OUTLINE_DOCK =
  "sticky bottom-0 z-10 grid-cols-4 gap-1 rounded-control border p-1 pb-essay-dock-bottom";
const PARAGRAPH_DOCK =
  "fixed inset-x-0 bottom-(--keyboard-inset) z-20 grid-cols-paragraph-dock gap-1.5 border-t px-2.5 pt-2 pb-paragraph-dock-bottom sm:justify-self-start sm:rounded-control sm:border";

export function EssayDock({
  label,
  paragraph,
  children,
}: {
  readonly label: string;
  readonly paragraph?: boolean;
  readonly children: ReactNode;
}): JSX.Element {
  let layout = OUTLINE_DOCK;
  if (paragraph === true) {
    layout = PARAGRAPH_DOCK;
  }
  return (
    <fieldset className={`${DOCK_LAYOUT} ${layout}`}>
      <legend className="sr-only">{label}</legend>
      {children}
    </fieldset>
  );
}
