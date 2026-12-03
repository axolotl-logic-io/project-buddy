import { createContext, use } from "react";

type OpenQuestPanel = (opener: HTMLElement) => void;

const OpenQuestPanelContext = createContext<OpenQuestPanel | undefined>(
  undefined,
);
OpenQuestPanelContext.displayName = "OpenQuestPanelContext";

function useOpenQuestPanel(): OpenQuestPanel | undefined {
  return use(OpenQuestPanelContext);
}

export { OpenQuestPanelContext, useOpenQuestPanel };
