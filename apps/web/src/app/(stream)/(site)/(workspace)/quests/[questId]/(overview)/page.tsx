import type { Viewport } from "next";
import type { JSX } from "react";
import { QuestContent } from "./quest-page.tsx";

// The keyboard shrinks the viewport so the performance composer stays reachable.
export const viewport: Viewport = { interactiveWidget: "resizes-content" };

// A navigation here shows the page at once, from its App Shell.
export const instant = true;

export default function QuestPage(
  props: PageProps<"/quests/[questId]">,
): JSX.Element {
  return <QuestContent {...props} />;
}
