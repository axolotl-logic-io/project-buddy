import { createContext, use } from "react";

type OpenQuestPanel = (opener: HTMLElement) => void;

const OpenQuestPanelContext = createContext<OpenQuestPanel | undefined>(
  undefined,
);

function useOpenQuestPanel(): OpenQuestPanel | undefined {
  return use(OpenQuestPanelContext);
}

export { OpenQuestPanelContext, useOpenQuestPanel };
