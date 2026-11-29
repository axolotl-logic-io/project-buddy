import type { ComponentProps, JSX } from "react";
import RitePage from "@/app/(stream)/(site)/(workspace)/grimoire/[riteId]/page.tsx";

export const instant = true;

export default function CompleteRitePage(
  props: ComponentProps<typeof RitePage>,
): JSX.Element {
  return <RitePage {...props} />;
}
