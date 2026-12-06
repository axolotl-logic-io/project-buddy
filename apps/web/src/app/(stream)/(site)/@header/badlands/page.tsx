import type { JSX } from "react";
import { HeaderLinksAt } from "@/components/header-links.tsx";

// Match this collection explicitly so soft navigation replaces the active header slot.
export default async function CollectionHeader({
  searchParams,
}: PageProps<"/badlands">): Promise<JSX.Element> {
  const { quest } = await searchParams;
  if (typeof quest !== "string") {
    return HeaderLinksAt({ path: ["badlands"] });
  }
  return HeaderLinksAt({ path: ["badlands"], quest });
}
