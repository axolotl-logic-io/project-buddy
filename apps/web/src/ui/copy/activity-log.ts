import type { LogFilter } from "@/health/activity-log.ts";
import { HEALING } from "@/health/health.ts";
import type { Cadence } from "@/streaks/streaks.ts";
import { CADENCE_COPY } from "@/ui/copy/cadence.ts";
import { pageTitle } from "@/ui/copy/site.ts";
import { formatAmount, formatCount } from "./count.ts";

// The Activity Log, under Home: a table for each day of the user's events
// and damage, with what each did to their health and experience.
export const ACTIVITY_LOG_COPY = {
  title: pageTitle("Activity Log"),
  heading: "Activity Log",
  intro:
    "Every event and every attack since your health began, a row each, with what it did to your health and experience.",
  rules: `Checking off a recurring task always heals ${formatCount(HEALING)}, up to 100. Your monster’s card on Home says what hits it and what it costs you tonight. A late check-off counts in its period and can take back damage for a missed recurring task. A monster’s stat sheet can make one-off check-offs heal too.`,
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
  healedBy: "Healed by checking off ",
  escaped: " escaped when time ran out",
  // A check-off's note, before its quest. A late one is at the end of the
  // period it was for, and names the day it was made.
  onTime: "on time",
  madeOn: (day: string): string => `late, checked off ${day}`,
  wrote: "Wrote a hundred words",
  wordSave: "Wrote ",
  words: (words: number): string => `${formatCount(words)} words`,
  wordHit: (monster: string, amount: string): string =>
    `hit the ${monster} for ${amount}`,
  hitPoints: (amount: number): string => `${formatAmount(amount)} hit points`,
  bit: " bit you at midnight",
  bitesTonight: " bites at midnight",
  biteNote: (amount: number): string =>
    `${formatCount(amount)} every night of the fight, whatever you do`,
  wordsShort: (amount: number): string => `${formatCount(amount)} words short`,
  wordsWritten: (words: number, goal: number): string =>
    `${formatCount(words)} of ${formatCount(goal)} words written`,
  shortfallTonight: (monster: string): string => `${monster} can hit you for `,
  preset: (preset: string): string => ` · ${preset}`,
  completedQuest: "Completed quest ",
  added: (count: number): string => {
    if (count === 1) {
      return "Added an imprint to ";
    }
    return `Added ${formatCount(count)} imprints to `;
  },
  attacked: (monster: string, questFight = false): string => {
    if (questFight) {
      return `The quest’s ${monster} hit you for `;
    }
    return `${monster} hit you for `;
  },
  hit: (monster: string, quest?: string): string => {
    if (quest !== undefined) {
      return `hit the ${monster} in ${quest}`;
    }
    return `hit the ${monster}`;
  },
  fightStarted: "Started a fight with the ",
  slain: "Slew the ",
  defeated: " defeated you",
  fled: "Fled from the ",
  // A missed task's note: what each cost.
  missedEach: (cadence: Cadence, count: number, attack: number): string => {
    const period = CADENCE_COPY.words(cadence).one;
    if (count === 1) {
      return `its ${period} ended undone`;
    }
    return `${formatCount(attack)} each, their ${period} ended undone`;
  },
  atStake: " not done yet",
  atStakeNote: (attack: number): string =>
    `${formatCount(attack)} each at midnight unless checked off`,
  reached: "Reached ",
  circle: (circle: number): string => `circle ${formatCount(circle)}`,
  // What a row names once it is gone.
  goneTask: "a removed task",
  goneList: "a removed scroll",
  goneQuest: "a quest no longer open to you",
  separator: "·",
  // The links between the log's pages, by their accessible name.
  pages: "Days",
  earlier: "Earlier days",
  latest: "Back to today",
} as const;
