import type { Viewport } from "next";
import React, { type JSX } from "react";
import { LoadingSkeleton } from "@/components/ui/loading-skeleton.tsx";
import { SITE_COPY } from "@/ui/copy/site.ts";
import { QuestContent } from "./quest-page.tsx";

// The keyboard shrinks the viewport so the performance composer stays reachable.
export const viewport: Viewport = { interactiveWidget: "resizes-content" };

// A navigation here shows the page at once, from its App Shell.
export const instant = true;

export default function QuestPage(
  props: PageProps<"/quests/[questId]">,
): JSX.Element {
  return (
    <React.Suspense
      fallback={
        <LoadingSkeleton label={SITE_COPY.loading} shapes={["line", "cards"]} />
      }
    >
      <QuestContent {...props} />
    </React.Suspense>
  );
}
