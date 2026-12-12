import type { JSX } from "react";
import { Ornament } from "@/components/ui/ornament.tsx";

// An ornamented rule between the parts of a page's folio.
function FolioDivider(): JSX.Element {
  const rule =
    "flex-1 border-t-(length:--rule-width) border-(color:--rule-ink) border-rule-style";
  return (
    <div
      aria-hidden="true"
      className="flex w-full items-center gap-2"
      data-folio-divider=""
    >
      <span className={rule} />
      <Ornament kind="divider" />
      <span className={rule} />
    </div>
  );
}

export { FolioDivider };
