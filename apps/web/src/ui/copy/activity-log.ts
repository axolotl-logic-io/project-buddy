import type { LogFilter } from "@/health/activity-log.ts";
import { HEALING, MISS_DAMAGE } from "@/health/health.ts";
import type { Cadence } from "@/streaks/streaks.ts";
import { CADENCE_COPY } from "@/ui/copy/cadence.ts";
import { pageTitle } from "@/ui/copy/site.ts";

// The Activity Log, under Home: a table for each day of the user's events
// and damage, with what each did to their health and experience.
export const ACTIVITY_LOG_COPY = {
  title: pageTitle("Activity Log"),
  heading: "Activity Log",
  intro:
    "Every event and every missed task since your health began, a row each, with what it did to your health and experience.",
  rules: `Missing a recurring task costs ${MISS_DAMAGE}, until someone checks it off for the day, week or month it missed. Checking off a task heals ${HEALING}. A late check-off counts in the day, week or month it was for.`,
  filterLabel: "Show",
  filters: {
    everything: "Everything",
    health: "Health",
    experience: "Experience",
  } satisfies Record<LogFilter, string>,
  today: "Today",
  // A day's heading after its weekday, or after Today.
  date: (day: string, month: string): string => `${day} ${month}`,
  // A day's change in its heading, for screen readers.
  dayChange: (health: string, experience: string): string =>
    `Health ${health}, experience ${experience}`,
  timeColumn: "Time",
  eventColumn: "Event",
  healthColumn: "Health",
  experienceColumn: "Experience",
  startedDay: "Started the day",
  endedDay: "Ended the day",
  now: "Now",
  midnight: "Midnight",
  tonight: "Tonight",
  // Each row's event, before what it names in bold.
  checkedOff: "Checked off ",
  // A check-off's note, before its quest. A late one is at the end of the
  // period it was for, and names the day it was made.
  onTime: "on time",
  madeOn: (day: string): string => `late, checked off ${day}`,
  wrote: "Wrote a hundred words",
  completedQuest: "Completed quest ",
  added: (count: number): string => {
    if (count === 1) {
      return "Added an item to ";
    }
    return `Added ${count} items to `;
  },
  missed: "Missed ",
  // A missed task's note: what each cost.
  missedEach: (cadence: Cadence, count: number): string => {
    const period = CADENCE_COPY.words(cadence).one;
    if (count === 1) {
      return `its ${period} ended undone`;
    }
    return `${MISS_DAMAGE} each, their ${period} ended undone`;
  },
  atStake: " not done yet",
  atStakeNote: `${MISS_DAMAGE} each at midnight unless checked off`,
  reached: "Reached ",
  circle: (circle: number): string => `circle ${circle}`,
  // What a row names once it is gone.
  goneTask: "a removed task",
  goneList: "a removed list",
  goneQuest: "a quest no longer open to you",
  separator: "·",
  // The links between the log's pages, by their accessible name.
  pages: "Days",
  earlier: "Earlier days",
  latest: "Back to today",
} as const;
