import { createContext } from "react";

const QuestPanelNavigationContext = createContext<() => void>(() => {
  // A Fight card outside the quest panel has no drawer to close.
});
QuestPanelNavigationContext.displayName = "QuestPanelNavigationContext";

export { QuestPanelNavigationContext };
