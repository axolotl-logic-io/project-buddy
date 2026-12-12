import type { Viewport } from "next";
import type { JSX } from "react";
import { QuestContent } from "./quest-page.tsx";

// Keep quest editors and dialogs within the viewport when the keyboard opens.
export const viewport: Viewport = { interactiveWidget: "resizes-content" };

export default function QuestPage(
  props: PageProps<"/quests/[questId]">,
): JSX.Element {
  return <QuestContent {...props} />;
}
