import type { Metadata } from "next";
import type { ComponentProps, JSX } from "react";
import GrimoirePage from "@/app/(stream)/(site)/(workspace)/grimoire/page.tsx";
import { GRIMOIRE_COPY } from "@/ui/copy/grimoire.ts";

export const metadata: Metadata = { title: GRIMOIRE_COPY.title };
export const instant = true;

export default function CompleteGrimoirePage(
  props: ComponentProps<typeof GrimoirePage>,
): JSX.Element {
  return <GrimoirePage {...props} />;
}
