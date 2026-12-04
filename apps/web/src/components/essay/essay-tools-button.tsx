"use client";

import { type JSX, type MouseEvent, useCallback } from "react";
import { useOpenQuestPanel } from "@/components/quest-panel-context.ts";
import { Button } from "@/components/ui/button.tsx";
import { Icon } from "@/components/ui/icon.tsx";
import { ESSAY_COPY } from "@/ui/copy/essay.ts";
import { selectEssayToolTab } from "./essay-tool-tab.ts";

function EssayToolsButton(): JSX.Element {
  const open = useOpenQuestPanel();
  const show = useCallback(
    (event: MouseEvent<HTMLButtonElement>): void => {
      selectEssayToolTab("essay");
      open?.(event.currentTarget);
    },
    [open],
  );
  return (
    <Button
      aria-haspopup="dialog"
      variant="secondary"
      disabled={open === undefined}
      onClick={show}
    >
      <Icon name="hourglass" />
      {ESSAY_COPY.tools}
    </Button>
  );
}

export { EssayToolsButton };
