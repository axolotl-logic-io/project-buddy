import type { EventCounts } from "@/experience/experience.ts";
import { FIGHT_ID, FIGHTER_ID, type Fight } from "@/fights/fight.ts";
import {
  type Monster,
  type MonsterId,
  monsterById,
} from "@/fights/monsters.ts";

import {
  type Activity,
  type ActivityFacts,
  replayActivity,
} from "@/health/health.ts";
import { userIdFixture } from "./id-fixtures.ts";

function fixtureMonster(id: MonsterId): Monster {
  const monster = monsterById(id);
  if (monster === undefined) {
    throw new Error(`Missing monster ${id}`);
  }
  return monster;
}

type FixtureActivityFacts = ActivityFacts & { readonly counts: EventCounts };

function fixtureActivity({ counts, ...facts }: FixtureActivityFacts): Activity {
  const user = userIdFixture();
  return replayActivity(user, new Map([[user, facts]]), counts).activity;
}

const SKELETON = fixtureMonster("skeleton");
const SNOOZE_IMP = fixtureMonster("snooze-imp");
const BURNOUT_WISP = fixtureMonster("burnout-wisp");
const EXAMPLE_FIGHT_ID = FIGHT_ID.parse("6a12f405-0462-4ef5-b12a-fdec8273ed22");

function fixtureFight(startedAt: Date): Fight {
  return {
    id: EXAMPLE_FIGHT_ID,
    monster: SNOOZE_IMP,
    startedAt,
    fledAt: null,
    fighters: [
      {
        id: FIGHTER_ID.parse(EXAMPLE_FIGHT_ID),
        joinedAt: startedAt,
        leftAt: null,
        reason: null,
      },
    ],
  };
}

export type { FixtureActivityFacts };
export {
  BURNOUT_WISP,
  fixtureActivity,
  fixtureFight,
  fixtureMonster,
  SKELETON,
  SNOOZE_IMP,
};
