"use client";

import { useLayoutEffect } from "react";
import { applyThemeOverride } from "./theme-choice.ts";
import type { ThemeMode } from "./themes.ts";

// Only the visible Timer can hold a link override. The router may keep
// the Timer mounted in a hidden Activity after the user leaves.
function TimerLinkTheme({ mode }: { readonly mode: ThemeMode }): null {
  useLayoutEffect(() => {
    applyThemeOverride(mode);
    return (): void => {
      applyThemeOverride(undefined);
    };
  }, [mode]);
  return null;
}

export { TimerLinkTheme };
