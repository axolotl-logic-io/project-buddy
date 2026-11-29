import type { ComponentProps, JSX } from "react";
import QuestLayout from "@/app/(stream)/(site)/(workspace)/quests/[questId]/(overview)/layout.tsx";

export default function CompleteQuestLayout(
  props: ComponentProps<typeof QuestLayout>,
): JSX.Element {
  return <QuestLayout {...props} />;
}
