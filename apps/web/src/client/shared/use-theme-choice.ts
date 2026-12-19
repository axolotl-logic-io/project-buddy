import { useSyncExternalStore } from "react";
import {
  readPreferredTheme,
  subscribeToThemeChoice,
} from "@/shared/presentation/themes/theme-choice.ts";
import {
  DEFAULT_THEME,
  findTheme,
  type Theme,
} from "@/shared/presentation/themes/themes.ts";

function serverTheme(): Theme {
  return DEFAULT_THEME;
}

// The browser's theme, kept current as it changes. A Timer link can change
// what the page shows while the picker edits this.
export function useThemeChoice(): Theme {
  const theme = useSyncExternalStore(
    subscribeToThemeChoice,
    readPreferredTheme,
    serverTheme,
  );
  return findTheme(theme) ?? DEFAULT_THEME;
}
