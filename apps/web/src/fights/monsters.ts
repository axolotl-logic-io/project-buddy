import { z } from "zod";

const MONSTER_ID = z.enum([
  "ink-imp",
  "candle-moth",
  "dust-wraith",
  "margin-gremlin",
  "hollow-clerk",
  "ledger-wyrm",
  "snooze-hydra",
  "the-unfinished",
]);

type MonsterId = z.infer<typeof MONSTER_ID>;

interface Monster {
  readonly id: MonsterId;
  readonly name: string;
  readonly line: string;
  readonly circle: number;
  readonly attack: number;
  readonly hitPoints: number;
}

const MONSTERS: readonly Monster[] = [
  {
    id: "ink-imp",
    name: "Ink Imp",
    line: "A blot that spreads when a page sits untouched.",
    circle: 1,
    attack: 3,
    hitPoints: 7,
  },
  {
    id: "candle-moth",
    name: "Candle Moth",
    line: "It eats the evening you meant to use.",
    circle: 1,
    attack: 6,
    hitPoints: 10,
  },
  {
    id: "dust-wraith",
    name: "Dust Wraith",
    line: "It settles on whatever you left for tomorrow.",
    circle: 3,
    attack: 6,
    hitPoints: 21,
  },
  {
    id: "margin-gremlin",
    name: "Margin Gremlin",
    line: "It fills the margins with things for later.",
    circle: 6,
    attack: 9,
    hitPoints: 30,
  },
  {
    id: "hollow-clerk",
    name: "Hollow Clerk",
    line: "It files every task under someday.",
    circle: 10,
    attack: 12,
    hitPoints: 45,
  },
  {
    id: "ledger-wyrm",
    name: "Ledger Wyrm",
    line: "It hoards the hours nobody counted.",
    circle: 15,
    attack: 15,
    hitPoints: 60,
  },
  {
    id: "snooze-hydra",
    name: "Snooze Hydra",
    line: "Silence one alarm and two more wake.",
    circle: 20,
    attack: 18,
    hitPoints: 90,
  },
  {
    id: "the-unfinished",
    name: "The Unfinished",
    line: "Every task begun and left.",
    circle: 30,
    attack: 24,
    hitPoints: 120,
  },
];

function monsterById(id: string): Monster | undefined {
  return MONSTERS.find((monster) => monster.id === id);
}

export type { Monster, MonsterId };
export { MONSTER_ID, MONSTERS, monsterById };
