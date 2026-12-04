"use client";

import { Tabs } from "radix-ui";
import type { JSX, ReactNode } from "react";
import { ESSAY_COPY } from "@/ui/copy/essay.ts";
import {
  selectEssayToolTab,
  TOOL_TAB,
  useEssayToolTab,
} from "./essay-tool-tab.ts";

function EssayToolTabs({
  essay,
  timer,
  quest,
}: {
  readonly essay: ReactNode;
  readonly timer: ReactNode;
  readonly quest: ReactNode;
}): JSX.Element {
  const selected = useEssayToolTab();
  return (
    <Tabs.Root value={selected} onValueChange={selectEssayToolTab}>
      <Tabs.List aria-label={ESSAY_COPY.tools} className="essay-tool-tabs">
        {TOOL_TAB.options.map((tab) => (
          <Tabs.Trigger value={tab} key={tab}>
            {ESSAY_COPY.toolTabs[tab]}
          </Tabs.Trigger>
        ))}
      </Tabs.List>
      <Tabs.Content
        forceMount={true}
        hidden={selected !== "essay"}
        value="essay"
      >
        {essay}
      </Tabs.Content>
      <Tabs.Content
        forceMount={true}
        hidden={selected !== "timer"}
        value="timer"
      >
        {timer}
      </Tabs.Content>
      <Tabs.Content
        forceMount={true}
        hidden={selected !== "quest"}
        value="quest"
      >
        {quest}
      </Tabs.Content>
    </Tabs.Root>
  );
}

export { EssayToolTabs };
