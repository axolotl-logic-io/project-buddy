import { type Clock, systemNow } from "@/clock.ts";
import {
  APPEARANCE_PREFERENCE_PATH,
  applyThemePreference,
  readAppliedTheme,
  themeChoiceCookie,
} from "@/themes/theme-choice.ts";
import { parseThemeChoice, type ThemeChoice } from "@/themes/themes.ts";

const MS_PER_SECOND = 1000;
let latestSave = Promise.resolve();

async function persist(choice: ThemeChoice, clock: Clock): Promise<void> {
  // Cookie Store writes secure cookies. On HTTP some browsers create a
  // cookie they cannot read or replace through a same-origin HTTP response.
  if (
    globalThis.location.protocol === "https:" &&
    "cookieStore" in globalThis
  ) {
    const { cookieStore } = globalThis;
    const { maxAge, ...cookie } = themeChoiceCookie(choice);
    try {
      await cookieStore.set({
        ...cookie,
        expires: clock().getTime() + maxAge * MS_PER_SECOND,
      });
      if ((await cookieStore.get(cookie.name))?.value === cookie.value) {
        return;
      }
    } catch {
      // Some browsers expose Cookie Store where it cannot write cookies.
    }
  }
  // HTTP and older browsers save through the same-origin preference route.
  const response = await fetch(APPEARANCE_PREFERENCE_PATH, {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(choice),
    keepalive: true,
  });
  if (!response.ok) {
    // The current document still reflects the selected appearance.
  }
}

function keepAppliedChoice(): void {
  // Browser policy or a failed request may prevent saving for the next visit.
}

// Updates the browser's preference immediately. Serial saves keep the last
// selection when the user switches appearances repeatedly.
function chooseMode(mode: string, clock: Clock = systemNow): void {
  const choice = parseThemeChoice({ theme: readAppliedTheme(), mode });
  applyThemePreference(choice);
  latestSave = latestSave
    .then(() => persist(choice, clock))
    .catch(keepAppliedChoice);
}

export { chooseMode };
