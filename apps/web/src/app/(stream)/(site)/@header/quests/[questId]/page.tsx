import type { JSX } from "react";
import { HeaderLinksAt } from "@/components/header-links.tsx";

export default async function QuestHeader({
  params,
}: PageProps<"/quests/[questId]">): Promise<JSX.Element> {
  const { questId } = await params;
  return HeaderLinksAt({ path: ["quests", questId] });
}
