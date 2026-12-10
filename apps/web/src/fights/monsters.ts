import { z } from "zod";

const MONSTER_ID = z.enum([
  "skeleton",
  "ghoul",
  "draugr",
  "revenant",
  "wraith",
  "lich",
  "snooze-imp",
  "burnout-wisp",
  "spine-beetle",
  "clutter-gnome",
  "heel-hound",
  "someday-spectre",
  "blank-book",
  "lapse-crawler",
  "page-worm",
  "backlog-wyvern",
  "busywork-hydra",
  "ink-kraken",
]);

type MonsterId = z.infer<typeof MONSTER_ID>;

interface DamageKinds {
  readonly recurring: number;
  readonly oneOff: number;
  readonly words: number;
}

interface WordShortfall {
  readonly goal: number;
  readonly attack?: number;
}

type Weakness = "any-check-off" | "recurring-check-off" | "essay-words";

interface MonsterStats {
  readonly id: MonsterId;
  readonly name: string;
  readonly line: string;
  readonly circle: number;
  readonly missedRecurring: number;
  readonly bite: number;
  readonly wordShortfall?: WordShortfall;
  readonly hitPoints: number;
  readonly fightDays?: number;
  readonly badge: "alarm-clock" | "sprint" | "quill-ink";
}

const SHORTFALL_WORDS_PER_DAMAGE = 50;

interface RosterMonster extends MonsterStats {
  readonly weakness: Weakness;
}

interface RetiredMonster extends MonsterStats {
  readonly weakness?: undefined;
  readonly damageMultipliers: DamageKinds;
}

type Monster = RosterMonster | RetiredMonster;

const DAMAGE_BY_WEAKNESS: Readonly<Record<Weakness, DamageKinds>> = {
  "any-check-off": { recurring: 1, oneOff: 1, words: 0 },
  "recurring-check-off": { recurring: 1, oneOff: 0, words: 0 },
  "essay-words": { recurring: 0, oneOff: 0, words: 1 },
};

const ACTIVE_MONSTERS: readonly RosterMonster[] = [
  {
    id: "skeleton",
    name: "Skeleton",
    line: "",
    circle: 1,
    weakness: "any-check-off",
    missedRecurring: 0,
    bite: 7,
    hitPoints: 6,
    badge: "sprint",
  },
  {
    id: "ghoul",
    name: "Ghoul",
    line: "",
    circle: 6,
    weakness: "recurring-check-off",
    missedRecurring: 4,
    bite: 0,
    hitPoints: 9,
    badge: "alarm-clock",
  },
  {
    id: "draugr",
    name: "Draugr",
    line: "",
    circle: 11,
    weakness: "essay-words",
    missedRecurring: 0,
    bite: 0,
    wordShortfall: { goal: 350 },
    hitPoints: 15,
    badge: "quill-ink",
  },
  {
    id: "revenant",
    name: "Revenant",
    line: "",
    circle: 16,
    weakness: "any-check-off",
    missedRecurring: 0,
    bite: 14,
    hitPoints: 24,
    badge: "sprint",
  },
  {
    id: "wraith",
    name: "Wraith",
    line: "",
    circle: 21,
    weakness: "recurring-check-off",
    missedRecurring: 7,
    bite: 0,
    hitPoints: 30,
    badge: "alarm-clock",
  },
  {
    id: "lich",
    name: "Lich",
    line: "",
    circle: 26,
    weakness: "essay-words",
    missedRecurring: 0,
    bite: 0,
    wordShortfall: { goal: 700 },
    hitPoints: 45,
    badge: "quill-ink",
  },
];

// Stored fights still need the stat sheets they started with.
const MONSTERS: readonly Monster[] = [
  ...ACTIVE_MONSTERS,
  {
    id: "snooze-imp",
    name: "Snooze Imp",
    line: "It hits snooze for you, again and again.",
    circle: 1,
    damageMultipliers: { recurring: 1, oneOff: 0, words: 0 },
    missedRecurring: 3,
    bite: 0,
    hitPoints: 7,
    badge: "alarm-clock",
  },
  {
    id: "burnout-wisp",
    name: "Burnout Wisp",
    line: "It burns bright at the start and leaves you in the dark.",
    circle: 1,
    damageMultipliers: { recurring: 1, oneOff: 1, words: 0 },
    missedRecurring: 0,
    bite: 2,
    hitPoints: 6,
    fightDays: 3,
    badge: "sprint",
  },
  {
    id: "spine-beetle",
    name: "Spine Beetle",
    line: "It gnaws the spine of every book you leave unwritten.",
    circle: 2,
    damageMultipliers: { recurring: 0, oneOff: 0, words: 1 },
    missedRecurring: 0,
    bite: 0,
    wordShortfall: { goal: 200, attack: 4 },
    hitPoints: 10,
    badge: "quill-ink",
  },
  {
    id: "clutter-gnome",
    name: "Clutter Gnome",
    line: "It hides the thing you need under everything else.",
    circle: 3,
    damageMultipliers: { recurring: 1, oneOff: 0, words: 0.5 },
    missedRecurring: 6,
    bite: 0,
    hitPoints: 21,
    badge: "alarm-clock",
  },
  {
    id: "heel-hound",
    name: "Heel Hound",
    line: "It snaps at your heels the moment you slow down.",
    circle: 4,
    damageMultipliers: { recurring: 1, oneOff: 1, words: 0 },
    missedRecurring: 0,
    bite: 4,
    hitPoints: 12,
    fightDays: 5,
    badge: "sprint",
  },
  {
    id: "someday-spectre",
    name: "Someday Spectre",
    line: "It haunts every plan that starts with “someday”.",
    circle: 6,
    damageMultipliers: { recurring: 1, oneOff: 1, words: 0 },
    missedRecurring: 0,
    bite: 6,
    hitPoints: 30,
    fightDays: 7,
    badge: "sprint",
  },
  {
    id: "blank-book",
    name: "Blank Book",
    line: "It stares back until you close it.",
    circle: 10,
    damageMultipliers: { recurring: 0, oneOff: 0, words: 1 },
    missedRecurring: 0,
    bite: 0,
    wordShortfall: { goal: 500, attack: 9 },
    hitPoints: 50,
    badge: "quill-ink",
  },
  {
    id: "lapse-crawler",
    name: "Lapse Crawler",
    line: "Every habit you let slip, crawling back after you.",
    circle: 15,
    damageMultipliers: { recurring: 1, oneOff: 0, words: 0 },
    missedRecurring: 15,
    bite: 0,
    hitPoints: 60,
    badge: "alarm-clock",
  },
  {
    id: "page-worm",
    name: "Page Worm",
    line: "It burrows through the pages you meant to write.",
    circle: 20,
    damageMultipliers: { recurring: 0, oneOff: 0, words: 1 },
    missedRecurring: 0,
    bite: 0,
    wordShortfall: { goal: 800, attack: 15 },
    hitPoints: 90,
    badge: "quill-ink",
  },
  {
    id: "backlog-wyvern",
    name: "Backlog Wyvern",
    line: "It grows fat on everything you put off.",
    circle: 20,
    damageMultipliers: { recurring: 1, oneOff: 1, words: 0 },
    missedRecurring: 0,
    bite: 8,
    hitPoints: 60,
    fightDays: 10,
    badge: "sprint",
  },
  {
    id: "busywork-hydra",
    name: "Busywork Hydra",
    line: "Finish one small task and two more grow back.",
    circle: 30,
    damageMultipliers: { recurring: 1, oneOff: 0, words: 0 },
    missedRecurring: 24,
    bite: 0,
    hitPoints: 120,
    badge: "alarm-clock",
  },
  {
    id: "ink-kraken",
    name: "Ink Kraken",
    line: "It drags every unwritten word into the deep.",
    circle: 30,
    damageMultipliers: { recurring: 0, oneOff: 0, words: 1 },
    missedRecurring: 0,
    bite: 0,
    wordShortfall: { goal: 1000, attack: 20 },
    hitPoints: 120,
    badge: "quill-ink",
  },
];

function monsterById(id: string): Monster | undefined {
  return MONSTERS.find((monster) => monster.id === id);
}

function damageMultipliers(monster: Monster): DamageKinds {
  if (monster.weakness !== undefined) {
    return DAMAGE_BY_WEAKNESS[monster.weakness];
  }
  return monster.damageMultipliers;
}

function canHit(monster: Monster, work: DamageKinds): boolean {
  const { recurring, oneOff, words } = damageMultipliers(monster);
  return (
    (recurring > 0 && work.recurring > 0) ||
    (oneOff > 0 && work.oneOff + work.recurring > 0) ||
    (words > 0 && work.words > 0)
  );
}

function countsWords(monster: Monster): boolean {
  const { recurring, oneOff, words } = damageMultipliers(monster);
  return words > 0 && recurring === 0 && oneOff === 0;
}

function shortfallDamage(
  { goal, attack }: WordShortfall,
  words: number,
): number {
  const missing = Math.max(0, goal - words);
  if (attack === undefined) {
    return Math.ceil(missing / SHORTFALL_WORDS_PER_DAMAGE);
  }
  return Math.ceil((attack * missing) / goal);
}

export type { DamageKinds, Monster, MonsterId, Weakness, WordShortfall };
export {
  ACTIVE_MONSTERS,
  canHit,
  countsWords,
  damageMultipliers,
  MONSTER_ID,
  MONSTERS,
  monsterById,
  SHORTFALL_WORDS_PER_DAMAGE,
  shortfallDamage,
};
