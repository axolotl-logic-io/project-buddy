// The durations of the timer this browser tab last showed, kept in the
// tab's session storage, so the Timer's setup offers them again in the same
// tab and nowhere else. The server never sees them. Without storage, as
// when the browser blocks it, nothing is kept and setup offers the
// defaults. Only the browser imports this module.
import {
  createBrowserPreferences,
  parsePreferenceJson,
  useBrowserPreference,
} from "@/browser-preferences.ts";
import {
  DEFAULT_DURATIONS,
  parseTimerDurations,
  type TimerDurations,
} from "@/timer/schedule.ts";

const KEY = "timer:durations";

const preferences = createBrowserPreferences(
  (stored) =>
    parseTimerDurations(parsePreferenceJson(stored)) ?? DEFAULT_DURATIONS,
  "silent",
  "sessionStorage",
);

function useRememberedDurations(): TimerDurations {
  return useBrowserPreference(preferences, KEY);
}

// Keeps durations as the tab's last. A browser that refuses keeps nothing.
function rememberDurations({
  workMinutes,
  breakMinutes,
}: TimerDurations): void {
  preferences.write(KEY, JSON.stringify({ workMinutes, breakMinutes }));
}

export { rememberDurations, useRememberedDurations };
