"use client";

import type { JSX } from "react";
import { useHydrated } from "@/components/use-hydrated.ts";

// The page header's place for the page's panel control, such as the quest
// panel's, which quest-side-panel.tsx moves in. The page's content can
// hydrate before the header, so the place is marked, with
// HYDRATED_ATTRIBUTE, only once React has hydrated it: a control moved into
// the server's HTML before then would be a child that HTML lacks, and React
// would throw the header away and render it again, with React error #418.
function HeaderPanelControl(): JSX.Element {
  const hydrated = useHydrated();
  let marked: "" | undefined;
  if (hydrated) {
    marked = "";
  }
  return (
    <div
      className="header-panel-control absolute inset-y-0 end-0 empty:hidden has-[.quest-sidebar-expand]:w-panel-tab-width"
      data-hydrated={marked}
    />
  );
}

export { HeaderPanelControl };
