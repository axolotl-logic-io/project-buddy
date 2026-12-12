import { createContext, type Dispatch, type SetStateAction } from "react";

const HeaderPanelContext = createContext<{
  readonly host: HTMLElement | null;
  readonly setHost: Dispatch<SetStateAction<HTMLElement | null>>;
} | null>(null);
HeaderPanelContext.displayName = "HeaderPanelContext";

export { HeaderPanelContext };
