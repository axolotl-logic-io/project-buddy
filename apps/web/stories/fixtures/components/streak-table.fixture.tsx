// "use_case_home_streaks": Home's tables of streaks, one for each cadence,
// checked off in place in any of the last seven periods, before a task was
// added too.
import type { JSX } from "react";
import { StreakTable } from "@/client/features/home/streak-table.tsx";
import type { StreakGrimoire } from "@/shared/contracts/streaks/streak-grimoire.ts";
import type { StreakTaskPassages } from "@/shared/contracts/streaks/streak-task-passages.ts";
import { CADENCES } from "@/shared/domain/streaks/streaks.ts";
import {
  STREAK_GRIMOIRE,
  STREAK_PASSAGE_ID,
} from "./streak-grimoire.fixture.ts";

const TASK_PASSAGES: StreakTaskPassages = {
  choices: [
    {
      questId: STREAK_GRIMOIRE.quest.id,
      grimoireName: STREAK_GRIMOIRE.quest.name,
      id: STREAK_PASSAGE_ID,
      name: "Tasks",
    },
  ],
  defaults: { daily: STREAK_PASSAGE_ID },
};

const NO_PASSAGES: StreakTaskPassages = { choices: [], defaults: {} };
function streakTableFixture(): JSX.Element {
  return (
    <StreakTable
      cadence="daily"
      quests={[STREAK_GRIMOIRE]}
      taskPassages={TASK_PASSAGES}
    />
  );
}

function streakTable2Fixture(): JSX.Element {
  return (
    <StreakTable
      cadence="daily"
      quests={[STREAK_GRIMOIRE]}
      taskPassages={NO_PASSAGES}
    />
  );
}

function streakTable3Fixture({
  quests,
}: {
  readonly quests: readonly StreakGrimoire[];
}): JSX.Element {
  return (
    <>
      {CADENCES.map((cadence) => (
        <StreakTable
          key={cadence}
          cadence={cadence}
          quests={quests}
          taskPassages={NO_PASSAGES}
        />
      ))}
    </>
  );
}

export { streakTable2Fixture, streakTable3Fixture, streakTableFixture };
