import type { JSX } from "react";
import { PageWorkspace } from "@/components/page-workspace.tsx";
import { LoadingSkeleton } from "@/components/ui/loading-skeleton.tsx";
import { SITE_COPY } from "@/ui/copy/site.ts";

export default function QuestsLoading(): JSX.Element {
  return (
    <PageWorkspace>
      <div className="workspace-content quests-workspace">
        <LoadingSkeleton
          label={SITE_COPY.loading}
          shapes={["panel", "line", "cards"]}
        />
      </div>
    </PageWorkspace>
  );
}
