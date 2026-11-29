import type { JSX } from "react";
import { HeaderLinksAt } from "@/components/header-links.tsx";

// Keep the catch-all under /timer. Next's development matcher would also
// attach a root catch-all to /document pages in the separate complete tree.
export default async function TimerLinkHeader({
  params,
}: PageProps<"/timer/[...invalid]">): Promise<JSX.Element> {
  const { invalid } = await params;
  return HeaderLinksAt({ path: ["timer", ...invalid] });
}
