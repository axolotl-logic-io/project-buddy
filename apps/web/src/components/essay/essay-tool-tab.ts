import { useSyncExternalStore } from "react";
import { z } from "zod";

const TOOL_TAB = z.enum(["essay", "timer", "quest"]);
type ToolTab = z.infer<typeof TOOL_TAB>;
const STORAGE_KEY = "essay-tool-tab";

let selected: ToolTab | undefined;
const listeners = new Set<() => void>();

function subscribe(notify: () => void): () => void {
  listeners.add(notify);
  globalThis.addEventListener("storage", notify);
  return (): void => {
    listeners.delete(notify);
    globalThis.removeEventListener("storage", notify);
  };
}

function defaultTab(): ToolTab {
  return "essay";
}

function readTab(): ToolTab {
  try {
    return (
      TOOL_TAB.safeParse(localStorage.getItem(STORAGE_KEY)).data ?? defaultTab()
    );
  } catch {
    return selected ?? defaultTab();
  }
}

function selectEssayToolTab(value: string): void {
  const tab = TOOL_TAB.safeParse(value).data;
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

function useEssayToolTab(): ToolTab {
  return useSyncExternalStore(subscribe, readTab, defaultTab);
}

export { selectEssayToolTab, TOOL_TAB, useEssayToolTab };
