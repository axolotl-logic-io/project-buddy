import type { JSX } from "react";
import { PassageSettings } from "@/client/features/passages/passage-settings.tsx";
import { PASSAGE_ID } from "@/shared/domain/passages/passage.ts";
import { grimoireIdFixture } from "../../../test/support/id-fixtures.ts";

const SAVED_GOAL = 2000;

const PARAGRAPH = "Marks on the wall.";
function passageSettingsFixture(): JSX.Element {
  return (
    <>
      <PassageSettings
        essay={{
          questId: grimoireIdFixture(),
          essayId: PASSAGE_ID.parse(crypto.randomUUID()),
        }}
        title="Rivers Remembered"
        wordGoal={SAVED_GOAL}
      />
      <main>{PARAGRAPH}</main>
    </>
  );
}

export { passageSettingsFixture, SAVED_GOAL };
