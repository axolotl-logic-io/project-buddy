import { useEffect, useState } from "react";
import { useSavedWords } from "@/essays/saved-words.ts";
import type { QuestId, UserId } from "@/ids.ts";
import { sprintStartMs, type TimerSchedule } from "@/timer/schedule.ts";
import { readSprintWordsAction } from "@/timer/sprint-action.ts";
import {
  type FollowedTimer,
  type SprintWords,
  sameSchedule,
} from "@/timer/sprints.ts";

interface SprintRead {
  readonly account: UserId;
  readonly questId: QuestId | undefined;
  readonly history: readonly FollowedTimer[];
  readonly saved: string;
  readonly day: number;
  readonly words: SprintWords | undefined;
}

function useSprintWords(
  account: UserId | undefined,
  history: readonly FollowedTimer[] | undefined,
  questId?: QuestId,
): SprintWords | undefined {
  const saved = useSavedWords();
  const [read, setRead] = useState<SprintRead>();
  const [day, setDay] = useState(0);
  let words: SprintWords | undefined;
  const matches =
    read !== undefined &&
    read.account === account &&
    read.questId === questId &&
    read.history === history;
  if (matches) {
    ({ words } = read);
  }
  useEffect(() => {
    if (words === undefined) {
      return;
    }
    const timeout = setTimeout(() => {
      setDay((previous) => previous + 1);
    }, words.msUntilNextDay);
    return (): void => {
      clearTimeout(timeout);
    };
  }, [words]);
  useEffect(() => {
    if (
      account === undefined ||
      history === undefined ||
      (matches && read.saved === saved && read.day === day)
    ) {
      return;
    }
    const timers = history;
    let active = true;
    async function refresh(user: UserId): Promise<void> {
      try {
        const answer = await readSprintWordsAction({
          account: user,
          questId,
          timers,
        });
        if (active) {
          setRead({
            account: user,
            questId,
            history: timers,
            saved,
            day,
            words: answer,
          });
        }
      } catch {
        // A failed read leaves the countdown and previous totals visible.
      }
    }
    refresh(account).catch(() => undefined);
    return (): void => {
      active = false;
    };
  }, [account, questId, history, saved, day, matches, read]);
  return words;
}

function currentSprintWords(
  words: SprintWords | undefined,
  schedule: TimerSchedule,
  now: number | undefined,
): number | undefined {
  if (words === undefined || now === undefined) {
    return undefined;
  }
  const start = sprintStartMs(schedule, now);
  return (
    words.sprints.find(
      ({ startMs, schedule: followed }) =>
        startMs === start && sameSchedule(followed, schedule),
    )?.words ?? 0
  );
}

export { currentSprintWords, useSprintWords };
