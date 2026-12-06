import { z } from "zod";

const MONSTER_ID = z.enum([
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
  readonly attack: number;
}

interface Monster {
  readonly id: MonsterId;
  readonly name: string;
  readonly line: string;
  readonly circle: number;
  readonly resistances: DamageKinds;
  readonly missedRecurring: number;
  readonly bite: number;
  readonly wordShortfall?: WordShortfall;
  readonly oneOffHealing: number;
  readonly hitPoints: number;
  readonly fightDays?: number;
  readonly badge: "alarm-clock" | "sprint" | "quill-ink";
}

const MONSTERS: readonly Monster[] = [
  {
    id: "snooze-imp",
    name: "Snooze Imp",
    line: "It hits snooze for you, again and again.",
    circle: 1,
    resistances: { recurring: 1, oneOff: 0, words: 0 },
    missedRecurring: 3,
    bite: 0,
    oneOffHealing: 0,
    hitPoints: 7,
    badge: "alarm-clock",
  },
  {
    id: "burnout-wisp",
    name: "Burnout Wisp",
    line: "It burns bright at the start and leaves you in the dark.",
    circle: 1,
    resistances: { recurring: 1, oneOff: 1, words: 0 },
    missedRecurring: 0,
    bite: 2,
    oneOffHealing: 1,
    hitPoints: 6,
    fightDays: 3,
    badge: "sprint",
  },
  {
    id: "spine-beetle",
    name: "Spine Beetle",
    line: "It gnaws the spine of every book you leave unwritten.",
    circle: 2,
    resistances: { recurring: 0, oneOff: 0, words: 1 },
    missedRecurring: 0,
    bite: 0,
    wordShortfall: { goal: 200, attack: 4 },
    oneOffHealing: 0,
    hitPoints: 10,
    badge: "quill-ink",
  },
  {
    id: "clutter-gnome",
    name: "Clutter Gnome",
    line: "It hides the thing you need under everything else.",
    circle: 3,
    resistances: { recurring: 1, oneOff: 0, words: 0.5 },
    missedRecurring: 6,
    bite: 0,
    oneOffHealing: 0,
    hitPoints: 21,
    badge: "alarm-clock",
  },
  {
    id: "heel-hound",
    name: "Heel Hound",
    line: "It snaps at your heels the moment you slow down.",
    circle: 4,
    resistances: { recurring: 1, oneOff: 1, words: 0 },
    missedRecurring: 0,
    bite: 4,
    oneOffHealing: 1,
    hitPoints: 12,
    fightDays: 5,
    badge: "sprint",
  },
  {
    id: "someday-spectre",
    name: "Someday Spectre",
    line: "It haunts every plan that starts with “someday”.",
    circle: 6,
    resistances: { recurring: 1, oneOff: 1, words: 0 },
    missedRecurring: 0,
    bite: 6,
    oneOffHealing: 1,
    hitPoints: 30,
    fightDays: 7,
    badge: "sprint",
  },
  {
    id: "blank-book",
    name: "Blank Book",
    line: "It stares back until you close it.",
    circle: 10,
    resistances: { recurring: 0, oneOff: 0, words: 1 },
    missedRecurring: 0,
    bite: 0,
    wordShortfall: { goal: 500, attack: 9 },
    oneOffHealing: 0,
    hitPoints: 50,
    badge: "quill-ink",
  },
  {
    id: "lapse-crawler",
    name: "Lapse Crawler",
    line: "Every habit you let slip, crawling back after you.",
    circle: 15,
    resistances: { recurring: 1, oneOff: 0, words: 0 },
    missedRecurring: 15,
    bite: 0,
    oneOffHealing: 0,
    hitPoints: 60,
    badge: "alarm-clock",
  },
  {
    id: "page-worm",
    name: "Page Worm",
    line: "It burrows through the pages you meant to write.",
    circle: 20,
    resistances: { recurring: 0, oneOff: 0, words: 1 },
    missedRecurring: 0,
    bite: 0,
    wordShortfall: { goal: 800, attack: 15 },
    oneOffHealing: 0,
    hitPoints: 90,
    badge: "quill-ink",
  },
  {
    id: "backlog-wyvern",
    name: "Backlog Wyvern",
    line: "It grows fat on everything you put off.",
    circle: 20,
    resistances: { recurring: 1, oneOff: 1, words: 0 },
    missedRecurring: 0,
    bite: 8,
    oneOffHealing: 1,
    hitPoints: 60,
    fightDays: 10,
    badge: "sprint",
  },
  {
    id: "busywork-hydra",
    name: "Busywork Hydra",
    line: "Finish one small task and two more grow back.",
    circle: 30,
    resistances: { recurring: 1, oneOff: 0, words: 0 },
    missedRecurring: 24,
    bite: 0,
    oneOffHealing: 0,
    hitPoints: 120,
    badge: "alarm-clock",
  },
  {
    id: "ink-kraken",
    name: "Ink Kraken",
    line: "It drags every unwritten word into the deep.",
    circle: 30,
    resistances: { recurring: 0, oneOff: 0, words: 1 },
    missedRecurring: 0,
    bite: 0,
    wordShortfall: { goal: 1000, attack: 20 },
    oneOffHealing: 0,
    hitPoints: 120,
    badge: "quill-ink",
  },
];

function monsterById(id: string): Monster | undefined {
  return MONSTERS.find((monster) => monster.id === id);
}

function canHit(monster: Monster, work: DamageKinds): boolean {
  const { recurring, oneOff, words } = monster.resistances;
  return (
    (recurring > 0 && work.recurring > 0) ||
    (oneOff > 0 && work.oneOff + work.recurring > 0) ||
    (words > 0 && work.words > 0)
  );
}

function countsWords({ resistances }: Monster): boolean {
  return (
    resistances.words > 0 &&
    resistances.recurring === 0 &&
    resistances.oneOff === 0
  );
}

function shortfallDamage(
  { goal, attack }: WordShortfall,
  words: number,
): number {
  return Math.ceil((attack * Math.max(0, goal - words)) / goal);
}

export type { DamageKinds, Monster, MonsterId, WordShortfall };
export {
  canHit,
  countsWords,
  MONSTER_ID,
  MONSTERS,
  monsterById,
  shortfallDamage,
};
