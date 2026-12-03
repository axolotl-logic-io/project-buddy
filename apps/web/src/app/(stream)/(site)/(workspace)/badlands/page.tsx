import type { Metadata } from "next";
import type { JSX } from "react";
import { requireUser } from "@/auth/current-user.ts";
import { Badlands } from "@/components/badlands.tsx";
import { readBadlands } from "@/fights/badlands.ts";
import { FIGHTS_COPY } from "@/ui/copy/fights.ts";
import { pageTitle } from "@/ui/copy/site.ts";

export const metadata: Metadata = { title: pageTitle(FIGHTS_COPY.badlands) };
export const instant = true;

export default async function BadlandsPage({
  searchParams,
}: PageProps<"/badlands">): Promise<JSX.Element> {
  const [user, { quest }] = await Promise.all([requireUser(), searchParams]);
  const view = await readBadlands(user.id, quest);
  return <Badlands key={view.quest?.id} view={view} />;
}
