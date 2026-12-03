import type { JSX } from "react";
import { PageWorkspace } from "@/components/page-workspace.tsx";
import { LoadingSkeleton } from "@/components/ui/loading-skeleton.tsx";
import { SITE_COPY } from "@/ui/copy/site.ts";

export default function GrimoireLoading(): JSX.Element {
  return (
    <PageWorkspace>
      <div className="workspace-content">
        <LoadingSkeleton label={SITE_COPY.loading} shapes={["line", "cards"]} />
      </div>
    </PageWorkspace>
  );
}
