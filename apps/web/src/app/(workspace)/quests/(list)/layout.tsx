import type { JSX } from "react";
import { PageFrame } from "@/components/ui/page-frame.tsx";

// Reserve the finder’s width while its results load.
export default function QuestListLayout({
  children,
}: LayoutProps<"/quests">): JSX.Element {
  return <PageFrame layout="compact">{children}</PageFrame>;
}
