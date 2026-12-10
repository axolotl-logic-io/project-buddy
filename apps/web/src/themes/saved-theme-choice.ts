import { cookies } from "next/headers";
import { parseThemeChoiceCookie, THEME_COOKIE_NAME } from "./theme-choice.ts";
import type { ThemeChoice } from "./themes.ts";

// The appearance to render in this browser's page.
async function readSavedThemeChoice(): Promise<ThemeChoice> {
  return parseThemeChoiceCookie(
    (await cookies()).get(THEME_COOKIE_NAME)?.value,
  );
}

export { readSavedThemeChoice };
