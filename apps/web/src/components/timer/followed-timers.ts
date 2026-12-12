import {
  createBrowserPreferences,
  parsePreferenceJson,
  type StorageScope,
  useBrowserPreference,
} from "@/browser-preferences.ts";
import type { QuestId, UserId } from "@/ids.ts";
import type { TimerSchedule } from "@/timer/schedule.ts";
import {
  activeTimer,
  changeFollowedTimer,
  FOLLOWED_TIMERS,
  type FollowedTimer,
} from "@/timer/sprints.ts";

const EMPTY: readonly FollowedTimer[] = [];
const preferences = createBrowserPreferences(
  (stored) =>
    FOLLOWED_TIMERS.safeParse(parsePreferenceJson(stored)).data ?? EMPTY,
  "failed-write",
  "localStorage",
  "",
);

function useFollowedTimers(
  account: UserId,
  questId?: QuestId,
): {
  readonly schedule: TimerSchedule | undefined;
  readonly history: readonly FollowedTimer[];
} {
  const history = useBrowserPreference(
    preferences,
    timerKey(account, questId),
    timerScope(questId),
  );
  return { schedule: activeTimer(history), history };
}

function timerKey(account: UserId, questId?: QuestId): string {
  return `timer:following:${account}:${questId ?? "global"}`;
}

function timerScope(questId: QuestId | undefined): StorageScope {
  if (questId === undefined) {
    return "localStorage";
  }
  return "sessionStorage";
}

function followTimer(
  account: UserId,
  schedule: TimerSchedule | undefined,
  at: number,
  questId?: QuestId,
): void {
  const key = timerKey(account, questId);
  const scope = timerScope(questId);
  const previous = preferences.decode(preferences.snapshot(key, scope));
  const following = changeFollowedTimer(previous, schedule, at);
  if (following === previous) {
    return;
  }
  preferences.write(key, JSON.stringify(following), scope);
}

export { followTimer, useFollowedTimers };
