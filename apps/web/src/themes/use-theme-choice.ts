import { useSyncExternalStore } from "react";
import {
  readAppliedTheme,
  readPreferredMode,
  subscribeToThemeChoice,
} from "@/themes/theme-choice.ts";
import {
  DEFAULT_THEME_CHOICE,
  parseThemeChoice,
  type ThemeChoice,
  type ThemeId,
  type ThemeMode,
} from "@/themes/themes.ts";

function serverTheme(): ThemeId {
  return DEFAULT_THEME_CHOICE.theme;
}

function serverMode(): ThemeMode {
  return DEFAULT_THEME_CHOICE.mode;
}

// The browser's appearance preference, kept current as it changes. A
// Timer link can change what the page displays while the picker edits this.
export function useThemeChoice(): ThemeChoice {
  const theme = useSyncExternalStore(
    subscribeToThemeChoice,
    readAppliedTheme,
    serverTheme,
  );
  const mode = useSyncExternalStore(
    subscribeToThemeChoice,
    readPreferredMode,
    serverMode,
  );
  return parseThemeChoice({ theme, mode });
}
