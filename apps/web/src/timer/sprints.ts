import { z } from "zod";
import { INSTANT_MS, SCHEDULE, type TimerSchedule } from "./schedule.ts";

const FOLLOWED_TIMER = z.object({
  schedule: SCHEDULE,
  fromMs: INSTANT_MS,
  untilMs: INSTANT_MS.optional(),
});

const FOLLOWED_TIMERS = z.array(FOLLOWED_TIMER).refine((timers) =>
  timers.every(({ fromMs, untilMs }, index) => {
    if (untilMs !== undefined && untilMs <= fromMs) {
      return false;
    }
    if (index === 0) {
      return true;
    }
    const previousEnd = timers.at(index - 1)?.untilMs;
    return previousEnd !== undefined && previousEnd <= fromMs;
  }),
);

type FollowedTimer = z.infer<typeof FOLLOWED_TIMER>;

interface Sprint {
  readonly startMs: number;
  readonly schedule: TimerSchedule;
  readonly words: number;
  readonly writtenToday: boolean;
}

interface SprintWords {
  readonly timeZone: string;
  readonly msUntilNextDay: number;
  readonly sprints: readonly Sprint[];
}

function sameSchedule(a: TimerSchedule, b: TimerSchedule): boolean {
  return (
    a.startMs === b.startMs &&
    a.workMinutes === b.workMinutes &&
    a.breakMinutes === b.breakMinutes
  );
}

// Two days cover today's writing in any time zone, including long days
// when clocks go back. A stopped schedule may still be rejoined in the
// same cycle, so its history stays for that length of time as well.
const DAY_MS = 86_400_000;
const MINUTE_MS = 60_000;
const HISTORY_MS: number = 2 * DAY_MS;

function changeFollowedTimer(
  timers: readonly FollowedTimer[],
  schedule: TimerSchedule | undefined,
  at: number,
): readonly FollowedTimer[] {
  const latest = timers.at(-1);
  const active = activeTimer(timers);
  if (
    (active === undefined && schedule === undefined) ||
    (active !== undefined &&
      schedule !== undefined &&
      sameSchedule(active, schedule))
  ) {
    return timers;
  }
  const changedAt = Math.max(at, latest?.untilMs ?? latest?.fromMs ?? at);
  const history = timers.flatMap((timer) => {
    const untilMs = timer.untilMs ?? changedAt;
    const cycle =
      (timer.schedule.workMinutes + timer.schedule.breakMinutes) * MINUTE_MS;
    if (untilMs + cycle <= changedAt - HISTORY_MS || untilMs <= timer.fromMs) {
      return [];
    }
    return [{ ...timer, untilMs }];
  });
  if (schedule === undefined) {
    return history;
  }
  return [...history, { schedule, fromMs: changedAt }];
}

function activeTimer(
  timers: readonly FollowedTimer[],
): TimerSchedule | undefined {
  const latest = timers.at(-1);
  if (latest?.untilMs === undefined) {
    return latest?.schedule;
  }
  return undefined;
}

export {
  activeTimer,
  changeFollowedTimer,
  FOLLOWED_TIMERS,
  type FollowedTimer,
  type Sprint,
  type SprintWords,
  sameSchedule,
};
