import type { JSX } from "react";
import { HeaderLinksAt } from "@/components/header-links.tsx";

export default async function QuestHeader({
  params,
  searchParams,
}: PageProps<"/quests/[questId]">): Promise<JSX.Element> {
  const { questId } = await params;
  const { section } = await searchParams;
  if (typeof section === "string") {
    return HeaderLinksAt({ path: ["quests", questId], section });
  }
  return HeaderLinksAt({ path: ["quests", questId] });
}
