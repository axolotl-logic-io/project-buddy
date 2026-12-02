import type { Viewport } from "next";
import type { JSX } from "react";
import { QuestContent } from "@/app/(stream)/(site)/(workspace)/quests/[questId]/(overview)/quest-page.tsx";

export const viewport: Viewport = { interactiveWidget: "resizes-content" };
export const instant = true;

export default function CompleteQuestPage(
  props: PageProps<"/quests/[questId]">,
): JSX.Element {
  return <QuestContent {...props} />;
}
