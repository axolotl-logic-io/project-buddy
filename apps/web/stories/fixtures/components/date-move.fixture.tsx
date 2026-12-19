import type { JSX } from "react";
import { EditablePassage } from "@/client/features/passages/editable-passage.tsx";
import type { Passage } from "@/shared/contracts/passages/passage.ts";
import type { Spell } from "@/shared/contracts/passages/spell.ts";
import { PASSAGE_ID } from "@/shared/domain/passages/passage.ts";
import { SPELL_ID } from "@/shared/domain/passages/spell.ts";
import { grimoireIdFixture } from "../../../test/support/id-fixtures.ts";

const GRIMOIRE_ID = grimoireIdFixture();

const IDEAS: Passage = {
  id: PASSAGE_ID.parse("4b8d2f6a-1c3e-4a7b-9d5f-0e2c4a6b8d1f"),
  position: 0,
  name: "Ideas",
  type: "plain",
  version: 2,
};

const ABSTRACT: Spell = {
  id: SPELL_ID.parse("1f3a5c7e-9b2d-4f6a-8c0e-2d4f6a8c0e1b"),
  text: "Conference abstract due",
  taskNumber: null,
  checkedOff: false,
  recurring: false,
  day: null,
  cadence: "daily",
  createdAt: new Date("2026-11-10T08:00:00Z"),
};

const TODAY = "2026-11-30";

const DEADLINES: Passage = {
  id: PASSAGE_ID.parse("9e1c5a3d-7b2f-4d6e-8a0c-3f5b7d9e1a2c"),
  position: 1,
  name: "Deadlines",
  type: "date",
  version: 4,
};

const DATED: Spell = { ...ABSTRACT, day: "2026-12-03" };

const BIRTHDAYS: Passage = {
  id: PASSAGE_ID.parse("2c4e6a8b-0d1f-4a3c-9e5b-7d9f1b3d5e7a"),
  position: 2,
  name: "Birthdays",
  type: "date",
  version: 1,
};
function editablePassageFixture(): JSX.Element {
  return (
    <EditablePassage
      view="page"
      questId={GRIMOIRE_ID}
      list={IDEAS}
      contents={[ABSTRACT]}
      moveGrimoires={[
        {
          id: GRIMOIRE_ID,
          name: "Thesis",
          active: true,
          sharing: { kind: "private" },
          nextTaskNumber: 1,
          today: TODAY,
          passages: [IDEAS, DEADLINES],
        },
      ]}
      today={TODAY}
    />
  );
}

function editablePassage2Fixture(): JSX.Element {
  return (
    <EditablePassage
      view="page"
      questId={GRIMOIRE_ID}
      list={DEADLINES}
      contents={[DATED]}
      moveGrimoires={[
        {
          id: GRIMOIRE_ID,
          name: "Thesis",
          active: true,
          sharing: { kind: "private" },
          nextTaskNumber: 1,
          today: TODAY,
          passages: [DEADLINES, BIRTHDAYS],
        },
      ]}
      today={TODAY}
    />
  );
}

export {
  ABSTRACT,
  BIRTHDAYS,
  DATED,
  DEADLINES,
  editablePassage2Fixture,
  editablePassageFixture,
  GRIMOIRE_ID,
  IDEAS,
  TODAY,
};
