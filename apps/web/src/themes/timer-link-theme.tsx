"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useLayoutEffect } from "react";
import { applyThemeOverride, timerThemeOverride } from "./theme-choice.ts";

// The root document stays mounted when the router follows another link.
function TimerLinkTheme(): null {
  const mode = timerThemeOverride(usePathname(), useSearchParams());
  useLayoutEffect(() => {
    applyThemeOverride(mode);
  }, [mode]);
  return null;
}

export { TimerLinkTheme };
