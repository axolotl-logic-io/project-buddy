"use client";

import { type JSX, type ReactNode, use } from "react";
import { NewListBackContext } from "@/components/new-list-back-context.ts";
import { DialogStepFoot } from "@/components/ui/dialog-steps.tsx";
import { QUEST_OVERVIEW_COPY } from "@/ui/copy/quest-overview.ts";

// The foot of a New list step: Back first, when the step has one, then the
// step's own actions at the end.
function NewListFoot({
  children,
}: {
  readonly children?: ReactNode;
}): JSX.Element {
  const back = use(NewListBackContext);
  return (
    <DialogStepFoot backLabel={QUEST_OVERVIEW_COPY.newList.back} onBack={back}>
      {children}
    </DialogStepFoot>
  );
}

export { NewListFoot };
