import { useMemo, useSyncExternalStore } from "react";
import type { QuestId, UserId } from "@/ids.ts";
import type { TimerSchedule } from "@/timer/schedule.ts";
import {
  activeTimer,
  changeFollowedTimer,
  FOLLOWED_TIMERS,
  type FollowedTimer,
} from "@/timer/sprints.ts";

const EMPTY: readonly FollowedTimer[] = [];
const listeners = new Set<() => void>();
const fallback = new Map<string, string>();

function notify(): void {
  for (const listener of listeners) {
    listener();
  }
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  globalThis.addEventListener("storage", listener);
  return (): void => {
    listeners.delete(listener);
    globalThis.removeEventListener("storage", listener);
  };
}

function stored(account: UserId, questId?: QuestId): string {
  const key = timerKey(account, questId);
  try {
    return timerStorage(questId).getItem(key) ?? "";
  } catch {
    return fallback.get(key) ?? "";
  }
}

function empty(): string {
  return "";
}

function parse(storedTimers: string): readonly FollowedTimer[] {
  if (storedTimers !== "") {
    try {
      return FOLLOWED_TIMERS.parse(JSON.parse(storedTimers));
    } catch {
      return EMPTY;
    }
  }
  return EMPTY;
}

function useFollowedTimers(
  account: UserId,
  questId?: QuestId,
): {
  readonly schedule: TimerSchedule | undefined;
  readonly history: readonly FollowedTimer[];
} {
  const snapshot = useSyncExternalStore(
    subscribe,
    () => stored(account, questId),
    empty,
  );
  const history = useMemo(() => parse(snapshot), [snapshot]);
  return { schedule: activeTimer(history), history };
}

function timerKey(account: UserId, questId?: QuestId): string {
  return `timer:following:${account}:${questId ?? "global"}`;
}

function timerStorage(questId: QuestId | undefined): Storage {
  if (questId === undefined) {
    return localStorage;
  }
  return sessionStorage;
}

function followTimer(
  account: UserId,
  schedule: TimerSchedule | undefined,
  at: number,
  questId?: QuestId,
): void {
  const previous = parse(stored(account, questId));
  const following = changeFollowedTimer(previous, schedule, at);
  if (following === previous) {
    return;
  }
  const key = timerKey(account, questId);
  const value = JSON.stringify(following);
  try {
    timerStorage(questId).setItem(key, value);
  } catch {
    fallback.set(key, value);
  }
  notify();
}

export { followTimer, useFollowedTimers };
