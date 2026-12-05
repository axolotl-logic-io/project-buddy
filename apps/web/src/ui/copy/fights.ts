import type { ReactNode } from "react";
import {
  DAY_MS,
  type FighterName,
  type FightInProgress,
  HOUR_MS,
  MINUTE_MS,
} from "@/fights/fight.ts";
import { formatCount } from "./count.ts";

function dayCount(days: number): string {
  if (days === 1) {
    return "1 day";
  }
  return `${formatCount(days)} days`;
}

const FIGHTERS_LIST = new Intl.ListFormat("en", { type: "conjunction" });

function elsewhere(fight: FightInProgress): string {
  let place = "on Home";
  if (fight.quest !== undefined) {
    place = `in ${fight.quest.name}`;
  }
  return `You’re fighting the ${fight.monster.name} ${place}.`;
}

function taskCount(count: number): string {
  if (count === 1) {
    return "1 task";
  }
  return `${formatCount(count)} tasks`;
}

// A word for each way a fight ends, as its result shows it.
const OUTCOME_NAMES = {
  slaying: "Slain",
  defeated: "Defeated",
  fled: "Fled",
  expired: "Escaped",
} as const;

type Outcome = keyof typeof OUTCOME_NAMES;

// A fight's result in a sentence. A quest fight's is the fight's own, which
// its fighters share.
function resultSentence(
  outcome: Outcome,
  monster: string,
  questFight: boolean,
): string {
  if (outcome === "slaying") {
    return `The ${monster} was slain.`;
  }
  if (outcome === "expired") {
    return `Time ran out. The ${monster} escaped.`;
  }
  if (questFight && outcome === "fled") {
    return `Everyone fled from the ${monster}.`;
  }
  if (questFight) {
    return `The ${monster} defeated everyone fighting it.`;
  }
  if (outcome === "fled") {
    return `You fled from the ${monster}.`;
  }
  return `The ${monster} defeated you.`;
}

// What happened to the reader in a quest fight that ended another way.
function yourOutcome(outcome: Outcome, monster: string): string {
  if (outcome === "defeated") {
    return `The ${monster} defeated you before the fight ended.`;
  }
  if (outcome === "fled") {
    return `You fled from the ${monster} before the fight ended.`;
  }
  return "";
}

function fighterNames(names: readonly FighterName[]): string {
  return FIGHTERS_LIST.format(
    names.map(({ name, yourself }) => {
      if (yourself) {
        return "you";
      }
      return name;
    }),
  );
}

const FIGHTS_COPY = {
  heading: "Home fight",
  questHeading: "Quest fight",
  resultHeading: "Fight result",
  badlands: "Badlands",
  homeScope: "your Home fight",
  questScope: "this quest’s fight",
  questFights: "Quest fights",
  questLabelSeparator: " · ",
  questHasFight: "This quest already has a fight. You can join it below.",
  emptyQuestFight: "No monster yet.",
  join: "Join",
  joinMonster: (monster: string): string => `Join the ${monster} fight`,
  fighters: (names: readonly FighterName[]): string =>
    `Fighting: ${fighterNames(names)}`,
  fighterNames,
  openQuest: (quest: string): string => `Open ${quest}`,
  openQuests: "Open Quests",
  healAction: "Check off a recurring task",
  fleeToJoin: (fight: FightInProgress): string =>
    `${elsewhere(fight)} Flee from it to join.`,
  fleeToStart: (fight: FightInProgress): string =>
    `${elsewhere(fight)} Flee from it to start a fight here.`,
  healToJoin: "Heal by checking off recurring tasks to join a fight.",
  inactiveJoin: "Restore the quest to join its fight.",
  joined: (monster: string): string => `You joined the ${monster} fight.`,
  defeated: (monster: string): string => `The ${monster} defeated you.`,
  inactive: "Restore the quest to start a fight.",
  questNoTasks: "Add a task to this quest to start a fight.",
  choose: "Fight a monster",
  fight: "Fight",
  fightMonster: (monster: string): string => `Fight ${monster}`,
  attack: (power: number): string => `Attack ${formatCount(power)}`,
  hitPoints: (total: number): string => `${formatCount(total)} hit points`,
  timeLimit: (days: number): string => `${dayCount(days)} to slay`,
  timeLeft: (milliseconds: number): string => {
    if (milliseconds <= 0) {
      return "Time is up";
    }
    if (milliseconds >= DAY_MS) {
      return `${dayCount(Math.ceil(milliseconds / DAY_MS))} left`;
    }
    if (milliseconds > HOUR_MS) {
      const hours = Math.ceil(milliseconds / HOUR_MS);
      return `${formatCount(hours)} hours left`;
    }
    const minutes = Math.ceil(milliseconds / MINUTE_MS);
    if (minutes === 1) {
      return "1 minute left";
    }
    return `${formatCount(minutes)} minutes left`;
  },
  expired: (monster: string): string => `Time ran out. The ${monster} escaped.`,
  outcome: OUTCOME_NAMES,
  result: resultSentence,
  yourOutcome,
  experienceGained: (amount: number): string =>
    `+${formatCount(amount)} experience`,
  healthLost: (amount: number): string => `−${formatCount(amount)} health`,
  noEffects: "No change to health or experience.",
  effects: "Effects",
  briefing: (monster: string): string => `${monster} briefing`,
  briefingTasks: "Tasks that count",
  homeTasks: (count: number): string =>
    `${taskCount(count)} in your Active quests`,
  questTasks: (count: number, quest: string): string =>
    `${taskCount(count)} in ${quest}`,
  briefingDamage: "Each missed period",
  briefingSlaying: "Slaying",
  briefingTime: "Time",
  noTimeLimit: "No time limit",
  experienceToUnlock: (amount: number): string =>
    `${formatCount(amount)} more experience`,
  hitPointsLeft: (left: number, total: number): string =>
    `${formatCount(left)} of ${formatCount(total)} hit points`,
  meter: (monster: string): string => `${monster}’s hit points`,
  circle: (circle: number): string => `Circle ${formatCount(circle)}`,
  back: (destination: string): string => `← ${destination}`,
  withinReach: "Within reach",
  fartherOut: "Farther out",
  higherCircle: "Reach a higher circle to face these.",
  finishFight: (monster: string): string =>
    `Finish your fight with the ${monster} to choose another.`,
  fightOnHome: "View fight on Home",
  fightInQuest: (quest: string): string => `View fight in ${quest}`,
  slain: (count: number): string => `Slain ${formatCount(count)}`,
  // The credit at the foot of the Badlands. The links need keys, because the
  // sentence comes back as a list.
  artCredit: (sourceLink: ReactNode, licenseLink: ReactNode): ReactNode[] => [
    "Monster art by Lorc, Cathelineau and Delapouite, from ",
    sourceLink,
    ", ",
    licenseLink,
  ],
  artSource: "https://game-icons.net",
  artSourceName: "game-icons.net",
  artLicense: "CC BY 3.0",
  introduction: (scope: string, count: number, canJoin: boolean): string => {
    let tasks = `${formatCount(count)} tasks`;
    if (count === 1) {
      tasks = "1 task";
    }
    if (canJoin) {
      return `Monsters roam here. Join a fight in one of your quests, or choose a monster for ${scope}, which covers ${tasks}. You fight one monster at a time.`;
    }
    return `Monsters roam here. Choose one for ${scope}, which covers ${tasks}.`;
  },
  scopePreview: (count: number): string => {
    if (count === 1) {
      return "No monster yet. This quest’s fight would cover 1 task.";
    }
    return `No monster yet. This quest’s fight would cover ${formatCount(count)} tasks.`;
  },
  noTasks: "Add a task to an Active quest to start a fight.",
  noHealth: "Heal by checking off recurring tasks to start a fight.",
  tonight: "Tonight: ",
  noStake: "No damage at stake tonight.",
  stake: " not done yet, so ",
  atMidnight: " at midnight",
  healthAtStake: (amount: number): string => `−${formatCount(amount)} health`,
  comma: ", ",
  and: " and ",
  flee: "Flee",
  fled: (monster: string): string => `You fled from the ${monster}.`,
  fleeUndone: "Flee undone.",
  unavailable: "The fight changed or is unavailable. Try again.",
} as const;

export { FIGHTS_COPY };
