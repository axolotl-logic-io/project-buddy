import type { JSX } from "react";
import { EditablePassage } from "@/client/features/passages/editable-passage.tsx";
import type { Passage } from "@/shared/contracts/passages/passage.ts";
import type { Spell } from "@/shared/contracts/passages/spell.ts";
import { grimoireIdFixture } from "../../../test/support/id-fixtures.ts";

const GRIMOIRE_ID = grimoireIdFixture();
function editablePassageFixture({
  shown,
  contents,
}: {
  readonly shown: Passage;
  readonly contents: readonly Spell[];
}): JSX.Element {
  return (
    <EditablePassage
      view="page"
      questId={GRIMOIRE_ID}
      list={shown}
      contents={contents}
      moveGrimoires={[]}
    />
  );
}

export { editablePassageFixture };
