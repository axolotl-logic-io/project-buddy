import { useSyncExternalStore } from "react";
import { z } from "zod";

// The quest panel's tabs. Essay shows only beside an essay. An older saved
// Fight tab value is ignored so the panel falls back to its ordinary tab.
const QUEST_PANEL_TAB = z.enum(["essay", "quest", "timer"]);
type QuestPanelTab = z.infer<typeof QUEST_PANEL_TAB>;
const STORAGE_KEY = "quest-panel-tab";

let selected: QuestPanelTab | undefined;
const listeners = new Set<() => void>();

function subscribe(notify: () => void): () => void {
  listeners.add(notify);
  globalThis.addEventListener("storage", notify);
  return (): void => {
    listeners.delete(notify);
    globalThis.removeEventListener("storage", notify);
  };
}

function storedTab(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return selected ?? null;
  }
}

// The server has no browser storage, so no tab is remembered there.
function nothingStored(): null {
  return null;
}

// Chooses tab in every quest panel, and keeps it in this browser.
function selectQuestPanelTab(value: string): void {
  const tab = QUEST_PANEL_TAB.safeParse(value).data;
  if (tab === undefined) {
    return;
  }
  selected = tab;
  try {
    localStorage.setItem(STORAGE_KEY, tab);
  } catch {
    // This page still shows the selected tab.
  }
  for (const notify of listeners) {
    notify();
  }
}

// The tab the quest panel shows: the last one chosen in this browser, or
// Essay beside an essay and Quest elsewhere. Essay falls back to Quest
// where there is no essay.
function useQuestPanelTab(essay: boolean): QuestPanelTab {
  const tab = QUEST_PANEL_TAB.safeParse(
    useSyncExternalStore(subscribe, storedTab, nothingStored),
  ).data;
  if (tab === undefined) {
    if (essay) {
      return "essay";
    }
    return "quest";
  }
  if (tab === "essay" && !essay) {
    return "quest";
  }
  return tab;
}

export type { QuestPanelTab };
export { selectQuestPanelTab, useQuestPanelTab };
