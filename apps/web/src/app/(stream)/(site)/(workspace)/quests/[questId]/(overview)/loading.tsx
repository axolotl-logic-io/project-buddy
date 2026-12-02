import type { JSX } from "react";
import { LoadingSkeleton } from "@/components/ui/loading-skeleton.tsx";
import { SITE_COPY } from "@/ui/copy/site.ts";

export default function QuestLoading(): JSX.Element {
  return (
    <LoadingSkeleton label={SITE_COPY.loading} shapes={["line", "cards"]} />
  );
}
