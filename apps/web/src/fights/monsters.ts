import { z } from "zod";

const MONSTER_ID = z.enum([
  "dawdle-imp",
  "burnout-wisp",
  "clutter-gnome",
  "someday-spectre",
  "blank-book",
  "half-done",
  "backlog-wyvern",
  "busywork-hydra",
]);

type MonsterId = z.infer<typeof MONSTER_ID>;

interface Monster {
  readonly id: MonsterId;
  readonly name: string;
  readonly line: string;
  readonly circle: number;
  readonly attack: number;
  readonly hitPoints: number;
  readonly fightDays?: number;
}

const MONSTERS: readonly Monster[] = [
  {
    id: "dawdle-imp",
    name: "Dawdle Imp",
    line: "It tugs your sleeve toward anything but the task.",
    circle: 1,
    attack: 3,
    hitPoints: 7,
  },
  {
    id: "burnout-wisp",
    name: "Burnout Wisp",
    line: "It burns bright at the start and leaves you in the dark.",
    circle: 1,
    attack: 6,
    hitPoints: 10,
    fightDays: 3,
  },
  {
    id: "clutter-gnome",
    name: "Clutter Gnome",
    line: "It hides the thing you need under everything else.",
    circle: 3,
    attack: 6,
    hitPoints: 21,
  },
  {
    id: "someday-spectre",
    name: "Someday Spectre",
    line: "It haunts every plan that starts with “someday”.",
    circle: 6,
    attack: 9,
    hitPoints: 30,
    fightDays: 7,
  },
  {
    id: "blank-book",
    name: "Blank Book",
    line: "It stares back until you close it.",
    circle: 10,
    attack: 12,
    hitPoints: 45,
  },
  {
    id: "half-done",
    name: "Half-Done",
    line: "Every task begun and left, still crawling after you.",
    circle: 15,
    attack: 15,
    hitPoints: 60,
  },
  {
    id: "backlog-wyvern",
    name: "Backlog Wyvern",
    line: "It grows fat on everything you put off.",
    circle: 20,
    attack: 18,
    hitPoints: 90,
  },
  {
    id: "busywork-hydra",
    name: "Busywork Hydra",
    line: "Finish one small task and two more grow back.",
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
