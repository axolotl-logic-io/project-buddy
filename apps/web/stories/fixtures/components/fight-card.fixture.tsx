import type { JSX } from "react";
import { FightCard } from "@/client/features/fights/fight-card.tsx";
import {
  FIGHT_ID,
  type FightInProgress,
} from "@/shared/domain/fights/fight.ts";
import type { FightView } from "@/shared/presentation/fights/fight-view.ts";
import { SKELETON } from "../../../test/support/fights-test-kit.ts";

const FIGHT: FightInProgress = {
  id: FIGHT_ID.parse("6a12f405-0462-4ef5-b12a-fdec8273ed22"),
  monster: SKELETON,
  hitPointsLeft: SKELETON.hitPoints,
  wordsToday: 0,
  checkOffsToday: 0,
  healingToday: 0,
};

const FIGHT_VIEW: FightView = {
  fight: FIGHT,
  result: undefined,
  work: { recurring: 1, oneOff: 0, words: 0 },
  atStake: [],
  blockers: [],
};

function fightCardFixture(view: FightView = FIGHT_VIEW): JSX.Element {
  return <FightCard view={view} />;
}

export { FIGHT, FIGHT_VIEW, fightCardFixture };
