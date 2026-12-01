import { Activity, createElement, use } from "next/dist/compiled/react";
import type { ReactElement } from "react";

interface HeldHydration {
  readonly ready: Promise<void>;
  readonly attempted: () => void;
}

function Header({
  hold,
}: {
  readonly hold: HeldHydration | undefined;
}): ReactElement {
  if (hold !== undefined) {
    hold.attempted();
    use(hold.ready);
  }
  return createElement("header", null, "Morning pages");
}

// The App Router hides the old slot in an Activity after navigating.
// The inner boundary still owns server HTML while its header suspends.
function HeaderAndMain({
  mode,
  hold,
}: {
  readonly mode: "visible" | "hidden";
  readonly hold?: HeldHydration;
}): ReactElement {
  return createElement(
    "div",
    null,
    createElement(Activity, {
      mode,
      children: createElement(Activity, {
        children: createElement(Header, { hold }),
      }),
    }),
    createElement("main", null, "Grimoire"),
  );
}

export { HeaderAndMain };
