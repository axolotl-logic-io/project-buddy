import type { Viewport } from "next";
import type { ComponentProps, JSX } from "react";
import QuestPage from "@/app/(stream)/(site)/(workspace)/quests/[questId]/(overview)/page.tsx";

export const viewport: Viewport = { interactiveWidget: "resizes-content" };
export const instant = true;

export default function CompleteQuestPage(
  props: ComponentProps<typeof QuestPage>,
): JSX.Element {
  return <QuestPage {...props} />;
}
