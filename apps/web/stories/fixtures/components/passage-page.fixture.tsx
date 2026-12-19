// "use_case_grimoire_passages" in use-cases/passages.md, in the browser: a list's
// page searches and adds its items from one box, reorders items with the
// keyboard, shows done items under Done and keeps its settings in a dialog
// behind a gear.
// What each change saves is the server tests'.
import type { JSX } from "react";
import { EditablePassage } from "@/client/features/passages/editable-passage.tsx";
import type { Passage } from "@/shared/contracts/passages/passage.ts";
import type { Spell } from "@/shared/contracts/passages/spell.ts";
import { PASSAGE_ID } from "@/shared/domain/passages/passage.ts";
import { grimoireIdFixture } from "../../../test/support/id-fixtures.ts";

const GRIMOIRE_ID = grimoireIdFixture();

const TASKS: Passage = {
  id: PASSAGE_ID.parse(crypto.randomUUID()),
  position: 0,
  name: "Tasks",
  type: "task",
  version: 3,
};

const ERRANDS: Passage = {
  id: PASSAGE_ID.parse(crypto.randomUUID()),
  position: 1,
  name: "Errands",
  type: "task",
  version: 1,
};
function editablePassageFixture({
  contents,
}: {
  readonly contents: readonly Spell[];
}): JSX.Element {
  return (
    <EditablePassage
      view="page"
      questId={GRIMOIRE_ID}
      list={TASKS}
      contents={contents}
      moveGrimoires={[
        {
          id: GRIMOIRE_ID,
          name: "Travel",
          active: true,
          sharing: { kind: "private" },
          nextTaskNumber: 4,
          today: "2026-12-01",
          passages: [ERRANDS],
        },
      ]}
      tallies={undefined}
      today={undefined}
    />
  );
}

export { editablePassageFixture, GRIMOIRE_ID, TASKS };
