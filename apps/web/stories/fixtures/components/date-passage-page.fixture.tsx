// "use_case_prophecies_passages" in use-cases/passages.md, in the browser: a Dates
// list's page shows its dates in day order, each with its leaf and when it
// is, its past ones under a closed Past fold; and its Add a date dialog
// chooses a new date's day with the keyboard or a pointer. Today is the
// issue's Background's, Monday 30 November 2026. What each change saves is
// the server tests'.
import type { JSX } from "react";
import { EditablePassage } from "@/client/features/passages/editable-passage.tsx";
import type { Passage } from "@/shared/contracts/passages/passage.ts";
import type { Spell } from "@/shared/contracts/passages/spell.ts";
import { grimoireIdFixture } from "../../../test/support/id-fixtures.ts";

const GRIMOIRE_ID = grimoireIdFixture();

const TODAY = "2026-11-30";
function editablePassageFixture({
  list,
  contents,
}: {
  readonly list: Passage;
  readonly contents: readonly Spell[];
}): JSX.Element {
  return (
    <EditablePassage
      view="page"
      questId={GRIMOIRE_ID}
      list={list}
      contents={contents}
      moveGrimoires={[]}
      tallies={undefined}
      today={TODAY}
    />
  );
}

export { editablePassageFixture, GRIMOIRE_ID, TODAY };
