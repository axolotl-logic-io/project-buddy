import type { ComponentProps, JSX } from "react";
import QuestListLayout from "@/app/(stream)/(site)/(workspace)/quests/(list)/layout.tsx";

export default function CompleteQuestListLayout(
  props: ComponentProps<typeof QuestListLayout>,
): JSX.Element {
  return <QuestListLayout {...props} />;
}
