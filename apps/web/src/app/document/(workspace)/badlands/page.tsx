import type { Metadata } from "next";
import type { ComponentProps, JSX } from "react";
import BadlandsPage from "@/app/(stream)/(site)/(workspace)/badlands/page.tsx";
import { FIGHTS_COPY } from "@/ui/copy/fights.ts";
import { pageTitle } from "@/ui/copy/site.ts";

export const metadata: Metadata = { title: pageTitle(FIGHTS_COPY.badlands) };
export const instant = true;

export default function CompleteBadlandsPage(
  props: ComponentProps<typeof BadlandsPage>,
): JSX.Element {
  return <BadlandsPage {...props} />;
}
