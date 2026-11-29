import type { Metadata } from "next";
import type { ComponentProps, JSX } from "react";
import QuestsPage from "@/app/(stream)/(site)/(workspace)/quests/(list)/page.tsx";
import { QUESTS_COPY } from "@/ui/copy/quests.ts";

export const metadata: Metadata = { title: QUESTS_COPY.title };
export const instant = true;

export default function CompleteQuestsPage(
  props: ComponentProps<typeof QuestsPage>,
): JSX.Element {
  return <QuestsPage {...props} />;
}
