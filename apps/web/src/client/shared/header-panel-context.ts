import {
  createContext,
  type Dispatch,
  type SetStateAction,
  use,
  useLayoutEffect,
} from "react";

const HeaderPanelContext = createContext<{
  readonly shell: HTMLDivElement | null;
  readonly host: HTMLElement | null;
  readonly setHost: Dispatch<SetStateAction<HTMLElement | null>>;
} | null>(null);
HeaderPanelContext.displayName = "HeaderPanelContext";

// A panel publishes its layout state where the header and page content meet.
function usePanelLayout(
  panel: "site-timer" | "timer" | "quest",
  open: boolean,
  slides: boolean,
): void {
  const shell = use(HeaderPanelContext)?.shell;
  useLayoutEffect(() => {
    if (shell === undefined || shell === null) {
      return;
    }
    shell.toggleAttribute(`data-${panel}-open`, open);
    shell.toggleAttribute(`data-${panel}-slides`, slides);
    return (): void => {
      shell.removeAttribute(`data-${panel}-open`);
      shell.removeAttribute(`data-${panel}-slides`);
    };
  }, [panel, open, shell, slides]);
}

export { HeaderPanelContext, usePanelLayout };
