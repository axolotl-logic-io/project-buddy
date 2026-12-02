import { FIGHT_ID, type Fight } from "@/fights/home-fight.ts";
import {
  type Monster,
  type MonsterId,
  monsterById,
} from "@/fights/monsters.ts";

function fixtureMonster(id: MonsterId): Monster {
  const monster = monsterById(id);
  if (monster === undefined) {
    throw new Error(`Missing monster ${id}`);
  }
  return monster;
}

const INK_IMP = fixtureMonster("ink-imp");
const CANDLE_MOTH = fixtureMonster("candle-moth");
const EXAMPLE_FIGHT_ID = FIGHT_ID.parse("6a12f405-0462-4ef5-b12a-fdec8273ed22");

function fixtureFight(startedAt: Date): Fight {
  return {
    id: EXAMPLE_FIGHT_ID,
    monster: INK_IMP,
    startedAt,
    fledAt: null,
    settled: undefined,
  };
}

export { CANDLE_MOTH, fixtureFight, INK_IMP };
