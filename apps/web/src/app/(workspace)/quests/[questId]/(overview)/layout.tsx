import type { JSX } from "react";
import { PageFrame } from "@/components/ui/page-frame.tsx";

export default function QuestLayout({
  children,
}: LayoutProps<"/quests/[questId]">): JSX.Element {
  return <PageFrame layout="full">{children}</PageFrame>;
}
