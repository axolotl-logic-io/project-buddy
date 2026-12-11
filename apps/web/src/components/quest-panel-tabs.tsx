"use client";

import { Tabs } from "radix-ui";
import { type JSX, type ReactNode, useCallback, useState } from "react";
import {
  type QuestPanelTab,
  selectQuestPanelTab,
  useQuestPanelTab,
} from "@/components/quest-panel-tab.ts";
import { FOLDER_TAB_CLASSES } from "@/components/ui/folder-tab-classes.ts";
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
      className="@container -mx-(--header-gutter) mx-0 mt-4 -mb-3 flex min-w-0 flex-1 flex-col"
      value={selected}
      onValueChange={select}
    >
      <Tabs.List
        aria-label={QUEST_SIDEBAR_COPY.tabs}
        className="relative z-2 grid auto-cols-fr grid-flow-col items-end gap-1 px-(--header-gutter)"
        data-quest-panel-tabs=""
      >
        {tabs.map((tab) => (
          <Tabs.Trigger
            className={`min-w-0 justify-center gap-1.5 px-1 text-sm data-[state=active]:bg-field ${FOLDER_TAB_CLASSES}`}
            value={tab}
            key={tab}
          >
            <Icon
              className="@max-quest-tabs-compact:fourth-quest-tab:hidden"
              name={TAB_ICONS[tab]}
            />
            {QUEST_SIDEBAR_COPY.tabNames[tab]}
          </Tabs.Trigger>
        ))}
      </Tabs.List>
      {tabs.map((tab) => (
        <Tabs.Content
          className="relative z-1 min-w-0 flex-1 border-line border-t bg-field px-(--header-gutter) pt-3 pb-6"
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
