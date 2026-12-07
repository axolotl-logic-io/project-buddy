"use client";

import { Tabs } from "radix-ui";
import { type JSX, type ReactNode, useCallback, useState } from "react";
import {
  type QuestPanelTab,
  selectQuestPanelTab,
  useQuestPanelTab,
} from "@/components/quest-panel-tab.ts";
import { Icon } from "@/components/ui/icon.tsx";
import { QUEST_SIDEBAR_COPY } from "@/ui/copy/quest-sidebar.ts";

const TAB_ICONS = {
  essay: "list-essay",
  quest: "flag",
  fight: "swords",
  timer: "hourglass",
} as const;

// The quest panel's sections as folders, one open at a time, under folder
// tabs that share the panel's width: Quest, Fight and Timer, with Essay
// first beside an essay. Each keeps its state while another is open. The
// panel opens on show when given, then on the last tab chosen in this
// browser.
function QuestPanelTabs({
  pages,
  show,
}: {
  readonly pages: {
    readonly essay?: ReactNode;
    readonly quest: ReactNode;
    readonly fight: ReactNode;
    readonly timer: ReactNode;
  };
  readonly show?: QuestPanelTab | undefined;
}): JSX.Element {
  const remembered = useQuestPanelTab(pages.essay !== undefined);
  const [shown, setShown] = useState(show);
  const selected = shown ?? remembered;
  const tabs: QuestPanelTab[] = ["quest", "fight", "timer"];
  if (pages.essay !== undefined) {
    tabs.unshift("essay");
  }
  const select = useCallback((value: string): void => {
    setShown(undefined);
    selectQuestPanelTab(value);
  }, []);
  return (
    <Tabs.Root
      className="quest-panel-folders"
      value={selected}
      onValueChange={select}
    >
      <Tabs.List
        aria-label={QUEST_SIDEBAR_COPY.tabs}
        className="quest-panel-tabs"
      >
        {tabs.map((tab) => (
          <Tabs.Trigger className="quest-panel-tab" value={tab} key={tab}>
            <Icon name={TAB_ICONS[tab]} />
            {QUEST_SIDEBAR_COPY.tabNames[tab]}
          </Tabs.Trigger>
        ))}
      </Tabs.List>
      {tabs.map((tab) => (
        <Tabs.Content
          className="quest-panel-folder"
          forceMount={true}
          hidden={selected !== tab}
          key={tab}
          value={tab}
        >
          {pages[tab]}
        </Tabs.Content>
      ))}
    </Tabs.Root>
  );
}

export { QuestPanelTabs };
