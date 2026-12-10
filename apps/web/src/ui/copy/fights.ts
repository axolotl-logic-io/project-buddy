import type { ReactNode } from "react";
import { WORDS_PER_EXPERIENCE } from "@/essays/essay-words.ts";
import {
  DAY_MS,
  type FighterName,
  type FightInProgress,
  HOUR_MS,
  MINUTE_MS,
} from "@/fights/fight.ts";
import {
  countsWords,
  type DamageKinds,
  damageMultipliers,
  type Monster,
  SHORTFALL_WORDS_PER_DAMAGE,
  type Weakness,
} from "@/fights/monsters.ts";
import { formatAmount, formatCount } from "./count.ts";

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

const ALTERNATIVES = new Intl.ListFormat("en", { type: "disjunction" });

function workCount(tasks: number, essays: number): string {
  let count = taskCount(tasks);
  if (essays === 1) {
    count += " and 1 essay";
  } else if (essays > 1) {
    count += ` and ${formatCount(essays)} essays`;
  }
  return count;
}

const WEAKNESSES: Readonly<Record<Weakness, string>> = {
  "any-check-off": "Any check-off",
  "recurring-check-off": "Recurring check-offs",
  "essay-words": "Essay words",
};

function weakness({ weakness: kind }: Monster): string {
  if (kind !== undefined) {
    return WEAKNESSES[kind];
  }
  return "";
}

function tradingCardAttack(monster: Monster): string {
  if (monster.wordShortfall !== undefined) {
    return `Word shortfall · ${formatCount(monster.wordShortfall.goal)} words/day`;
  }
  if (monster.missedRecurring > 0) {
    return "Missed recurring tasks";
  }
  return "Attacks at Midnight";
}

function tradingCardDamage(monster: Monster): string {
  if (monster.wordShortfall !== undefined) {
    return `1 health per ${formatCount(SHORTFALL_WORDS_PER_DAMAGE)} words short`;
  }
  if (monster.missedRecurring > 0) {
    return `${formatCount(monster.missedRecurring)} health per missed task`;
  }
  return `${formatCount(monster.bite)} health daily`;
}

const HALF_DAMAGE = 0.5;

function withResistance(work: string, multiplier: number): string {
  if (multiplier === HALF_DAMAGE) {
    return `${work} at half`;
  }
  return work;
}

function hitByWork(monster: Monster): string {
  if (monster.weakness !== undefined) {
    return weakness(monster);
  }
  const { recurring, oneOff, words } = damageMultipliers(monster);
  const work: string[] = [];
  if (recurring > 0 && recurring === oneOff) {
    work.push(withResistance("any check-off", recurring));
  } else {
    if (recurring > 0) {
      work.push(withResistance("recurring check-offs", recurring));
    }
    if (oneOff > 0) {
      work.push(withResistance("one-off check-offs", oneOff));
    }
  }
  if (words > 0) {
    work.push(withResistance("words", words));
  }
  return work.join(", and by ");
}

function hitBy(monster: Monster): string {
  if (monster.weakness !== undefined) {
    return `Weak against ${hitByWork(monster).toLowerCase()}`;
  }
  return `Hit by ${hitByWork(monster)}`;
}

function attackRules(monster: Monster): readonly string[] {
  const rules: string[] = [];
  if (monster.bite > 0) {
    rules.push(`Bite · ${formatCount(monster.bite)} health at midnight`);
  }
  if (monster.missedRecurring > 0) {
    rules.push(
      `${formatCount(monster.missedRecurring)} health per missed recurring task`,
    );
  }
  const { wordShortfall } = monster;
  if (wordShortfall !== undefined) {
    const goal = formatCount(wordShortfall.goal);
    if (wordShortfall.attack === undefined) {
      rules.push(
        `1 health per ${formatCount(SHORTFALL_WORDS_PER_DAMAGE)} words short of ${goal}, rounding up`,
      );
    } else {
      rules.push(
        `Up to ${formatCount(wordShortfall.attack)} health if you fall short of ${goal} words`,
      );
    }
  }
  return rules;
}

function requiredWork(monster: Monster, quest: boolean): string {
  const { name } = monster;
  const { recurring, oneOff, words } = damageMultipliers(monster);
  const work: string[] = [];
  if (oneOff > 0) {
    work.push("a task");
  } else if (recurring > 0) {
    work.push("a recurring task");
  }
  if (words > 0) {
    work.push("an essay");
  }
  let place = "an Active quest";
  if (quest) {
    place = "this quest";
  }
  return `Add ${ALTERNATIVES.format(work)} to ${place} to fight the ${name}.`;
}

function points(monster: Monster, amount: number): number {
  if (countsWords(monster)) {
    return (amount * WORDS_PER_EXPERIENCE) / damageMultipliers(monster).words;
  }
  return amount;
}

function meterUnit(monster: Monster): "words" | "hit points" {
  if (countsWords(monster)) {
    return "words";
  }
  return "hit points";
}

function capacity(monster: Monster): string {
  return `${formatAmount(points(monster, monster.hitPoints))} ${meterUnit(monster)}`;
}

function remaining(monster: Monster, left: number): string {
  let unit: string = meterUnit(monster);
  if (countsWords(monster)) {
    unit += " left";
  }
  return `${formatAmount(points(monster, left))} of ${formatAmount(points(monster, monster.hitPoints))} ${unit}`;
}

function fightPreset(monster: Monster): string {
  const total = capacity(monster);
  if (monster.fightDays !== undefined) {
    return `${total}, ${dayCount(monster.fightDays)}`;
  }
  return total;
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
  heading: "Badlands fight",
  questHeading: "Quest fight",
  resultHeading: "Fight result",
  badlands: "Badlands",
  questFights: "Quest fights",
  questLabelSeparator: " · ",
  questHasFight:
    "This quest already has a fight. You can join it under Quest fights.",
  emptyQuestFight: "No monster yet.",
  join: "Join",
  joinMonster: (monster: string): string => `Join the ${monster} fight`,
  fighters: (names: readonly FighterName[]): string =>
    `Fighting: ${fighterNames(names)}`,
  fighterNames,
  openQuest: (quest: string): string => `Open ${quest}`,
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
  choose: "Fight a monster",
  fight: "Fight",
  fightMonster: (monster: string): string => `Fight ${monster}`,
  hitBy,
  hitByWork,
  hitByLabel: "Hit by",
  hitBySentence: (monster: Monster): string => `${hitBy(monster)}.`,
  attackRules,
  attackLabel: "Attack",
  requiredWork,
  countsWords,
  points,
  capacity,
  remaining,
  remainingLabel: (
    monster: Monster,
  ): "Words left to slay" | "Hit points left" => {
    if (countsWords(monster)) {
      return "Words left to slay";
    }
    return "Hit points left";
  },
  remainingCount: (monster: Monster, left: number): string =>
    `${formatAmount(points(monster, left))} / ${formatAmount(points(monster, monster.hitPoints))}`,
  preset: fightPreset,
  dayCount,
  bite: (power: number): string => `Bites ${formatCount(power)}`,
  nightly: (attack: string): string => `${attack} a night`,
  missedRecurring: (power: number): string =>
    `Attack ${formatCount(power)} a missed recurring task`,
  wordsPerDay: (goal: number): string => `${formatCount(goal)} words a day`,
  upTo: (attack: number): string => `Up to ${formatCount(attack)}`,
  today: "Today: ",
  wordsToday: (words: number, goal: number): string =>
    `${formatCount(words)} of ${formatCount(goal)} words`,
  wordsToGo: (words: number): string => `${formatCount(words)} to go`,
  wordGoalMet: "Word goal met",
  checkOffs: (count: number): string => {
    if (count === 1) {
      return "1 check-off";
    }
    return `${formatCount(count)} check-offs`;
  },
  healthGained: (amount: number): string => `+${formatCount(amount)} health`,
  bitePace: (left: number): string => {
    if (left === 0) {
      return "Today’s healing covers tonight’s bite.";
    }
    return `${formatCount(left)} more today keeps you level with its bite.`;
  },
  biteTonight: "it bites for ",
  biteRegardless: " at midnight, whatever you do",
  shortTonight: (words: number): string =>
    `${formatCount(words)} words short so far, so `,
  attack: (power: number): string => `Attack ${formatCount(power)}`,
  hitPoints: (total: number): string => `${formatCount(total)} hit points`,
  hitPointsLabel: "Hit points",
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
  hitPointsLeft: (left: number, total: number): string =>
    `${formatCount(left)} of ${formatCount(total)} hit points`,
  meter: (monster: Monster): string =>
    `${monster.name}’s ${meterUnit(monster)}`,
  circle: (circle: number): string => `Circle ${formatCount(circle)}`,
  monstersLabel: "Monsters",
  locked: "Locked",
  weakAgainstLabel: "Weak against",
  attacksWithLabel: "Attacks with",
  damageLabel: "Damage",
  weakness,
  tradingCardAttack,
  tradingCardDamage,
  finishFight: (monster: string): string =>
    `Finish your fight with the ${monster} to choose another.`,
  fightOnHome: "View fight on Home",
  fightInQuest: (quest: string): string => `View fight in ${quest}`,
  slain: (count: number): string => `Slain ${formatCount(count)}`,
  // The credit at the foot of the Badlands. The links need keys, because the
  // sentence comes back as a list.
  artCredit: (sourceLink: ReactNode, licenseLink: ReactNode): ReactNode[] => [
    "Monster art by Lorc, from ",
    sourceLink,
    ", ",
    licenseLink,
  ],
  artSource: "https://game-icons.net",
  artSourceName: "game-icons.net",
  artLicense: "CC BY 3.0",
  scopePreview: (work: DamageKinds): string =>
    `No monster yet. This quest’s fight would cover ${workCount(work.recurring + work.oneOff, work.words)}.`,
  noHealth: "Heal by checking off recurring tasks to start a fight.",
  tonight: "Tonight: ",
  tonightLabel: "Tonight",
  fixedBite: "Fixed bite at midnight",
  wordsStillShort: (words: number): string =>
    `If you’re still ${formatCount(words)} words short`,
  ifUnchecked: "If you still need to check off ",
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
