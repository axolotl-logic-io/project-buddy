import type { FighterName, FightInProgress } from "@/fights/fight.ts";
import { formatCount } from "./count.ts";

const FIGHTERS_LIST = new Intl.ListFormat("en", { type: "conjunction" });

function elsewhere(fight: FightInProgress): string {
  let place = "on Home";
  if (fight.quest !== undefined) {
    place = `in ${fight.quest.name}`;
  }
  return `You’re fighting the ${fight.monster.name} ${place}.`;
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
  fleeToJoin: (fight: FightInProgress): string =>
    `${elsewhere(fight)} Flee from it to join.`,
  fleeToStart: (fight: FightInProgress): string =>
    `${elsewhere(fight)} Flee from it to start a fight here.`,
  healToJoin: "Heal by checking off one-off tasks to join a fight.",
  inactiveJoin: "Restore the quest to join its fight.",
  joined: (monster: string): string => `You joined the ${monster} fight.`,
  defeated: (monster: string): string => `The ${monster} defeated you.`,
  inactive: "Restore the quest to start a fight.",
  questNoTasks: "Make a task recurring in this quest to start a fight.",
  choose: "Fight a monster",
  fight: "Fight",
  fightMonster: (monster: string): string => `Fight ${monster}`,
  attack: (power: number): string => `Attack ${formatCount(power)}`,
  hitPoints: (total: number): string => `${formatCount(total)} hit points`,
  hitPointsLeft: (left: number, total: number): string =>
    `${formatCount(left)} of ${formatCount(total)} hit points`,
  meter: (monster: string): string => `${monster}’s hit points`,
  circle: (circle: number): string => `Circle ${formatCount(circle)}`,
  back: (destination: string): string => `← ${destination}`,
  withinReach: "Within reach",
  fartherOut: "Farther out",
  higherCircle: "Reach a higher circle to face these.",
  finishFight: (monster: string): string =>
    `Slay or flee from the ${monster} to choose another.`,
  slain: (count: number): string => `Slain ${formatCount(count)}`,
  introduction: (scope: string, count: number, canJoin: boolean): string => {
    let tasks = `${formatCount(count)} recurring tasks`;
    if (count === 1) {
      tasks = "1 recurring task";
    }
    if (canJoin) {
      return `Monsters roam here. Join a fight in one of your quests, or choose a monster for ${scope}, which covers ${tasks}. You fight one monster at a time.`;
    }
    return `Monsters roam here. Choose one for ${scope}, which covers ${tasks}.`;
  },
  scopePreview: (count: number): string => {
    if (count === 1) {
      return "No monster yet. This quest’s fight would cover 1 recurring task.";
    }
    return `No monster yet. This quest’s fight would cover ${formatCount(count)} recurring tasks.`;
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
