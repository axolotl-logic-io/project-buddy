import { createContext, useContext } from "react";

type OpenQuestPanel = (opener: HTMLElement) => void;

const OpenQuestPanelContext = createContext<OpenQuestPanel | undefined>(
  undefined,
);

function useOpenQuestPanel(): OpenQuestPanel | undefined {
  return useContext(OpenQuestPanelContext);
}

export { OpenQuestPanelContext, useOpenQuestPanel };
