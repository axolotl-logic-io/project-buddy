import type { JSX } from "react";
import { HeaderLinksAt } from "@/components/header-links.tsx";

export default async function RiteHeader({
  params,
}: PageProps<"/grimoire/[riteId]">): Promise<JSX.Element> {
  const { riteId } = await params;
  return HeaderLinksAt({ path: ["grimoire", riteId] });
}
