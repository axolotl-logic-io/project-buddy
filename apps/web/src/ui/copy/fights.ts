import { formatCount } from "./count.ts";

const FIGHTS_COPY = {
  heading: "Home fight",
  questHeading: "Quest fight",
  homeScope: "Your Home fight",
  questScope: "This quest’s fight",
  questFights: "Quest fights",
  questSummary: (monster: string, left: number, total: number): string =>
    `${monster} · ${formatCount(left)} of ${formatCount(total)} hit points`,
  defeated: (monster: string): string => `The ${monster} defeated you.`,
  inactive: "Restore the quest to start a fight.",
  questNoTasks: "Make a task recurring in this quest to start a fight.",
  choose: "Fight a monster",
  fight: "Fight",
  fightMonster: (monster: string): string => `Fight ${monster}`,
  close: "Close",
  attack: (power: number): string => `Attack ${formatCount(power)}`,
  hitPoints: (total: number): string => `${formatCount(total)} hit points`,
  hitPointsLeft: (left: number, total: number): string =>
    `${formatCount(left)} of ${formatCount(total)} hit points`,
  meter: (monster: string): string => `${monster}’s hit points`,
  circle: (circle: number): string => `Circle ${formatCount(circle)}`,
  scope: (scope: string, count: number): string => {
    if (count === 1) {
      return `${scope} covers 1 recurring task.`;
    }
    return `${scope} covers ${formatCount(count)} recurring tasks.`;
  },
  scopePreview: (scope: string, count: number): string => {
    if (count === 1) {
      return `No monster yet. ${scope} would cover 1 recurring task.`;
    }
    return `No monster yet. ${scope} would cover ${formatCount(count)} recurring tasks.`;
  },
  noTasks: "Make a task recurring in an Active quest to start a fight.",
  noHealth: "Heal by checking off one-off tasks to start a fight.",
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
