import type { JSX } from "react";
import { LoadingSkeleton } from "@/components/ui/loading-skeleton.tsx";
import { SITE_COPY } from "@/ui/copy/site.ts";

export default function ActivityLogLoading(): JSX.Element {
  return (
    <div className="workspace-content">
      <LoadingSkeleton
        label={SITE_COPY.loading}
        shapes={["line", "panel", "cards"]}
      />
    </div>
  );
}
