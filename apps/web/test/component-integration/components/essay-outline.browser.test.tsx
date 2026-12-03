import type { JSX } from "react";
import { describe, expect, test, vi } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { EssayPage } from "@/components/essay/essay-page.tsx";
import { changeOutlineAction } from "@/essays/essay-actions.ts";
import { NODE_ID, type OutlineNode } from "@/essays/outline.ts";
import { LIST_ID } from "@/lists/list.ts";
import { ESSAY_COPY } from "@/ui/copy/essay.ts";
import { REORDER_COPY } from "@/ui/copy/reorder.ts";
import { holdAction } from "../../support/hold-action-test-kit.ts";
import { questIdFixture, userIdFixture } from "../../support/id-fixtures.ts";
import { named } from "../../support/stable/named.ts";

const QUEST = questIdFixture();
const VIEWER = userIdFixture();
const ESSAY = LIST_ID.parse(crypto.randomUUID());
const INTRO: OutlineNode = {
  id: NODE_ID.parse(crypto.randomUUID()),
  kind: "section",
  parentId: null,
  name: "Introduction",
};
const FLOODS: OutlineNode = {
  id: NODE_ID.parse(crypto.randomUUID()),
  kind: "section",
  parentId: null,
  name: "Floods",
};
const FIRST: OutlineNode = {
  id: NODE_ID.parse(crypto.randomUUID()),
  kind: "paragraph",
  parentId: INTRO.id,
  content: "Marks on the wall.",
};
const SECOND: OutlineNode = {
  id: NODE_ID.parse(crypto.randomUUID()),
  kind: "paragraph",
  parentId: INTRO.id,
  content: "Maps of the river.",
};
const NODES: readonly OutlineNode[] = [INTRO, FIRST, SECOND, FLOODS];
const MARKS_FIRST = /Marks on the wall.*Maps of the river/su;
const MAPS_FIRST = /Maps of the river.*Marks on the wall/su;
const FLOODS_FIRST = /Floods.*Maps of the river/su;

function shown(nodes = NODES): JSX.Element {
  return (
    <EssayPage
      address={{ questId: QUEST, essayId: ESSAY }}
      viewer={VIEWER}
      quest="Delta history"
      title="Rivers Remembered"
      back={`/quests/${QUEST}`}
      outline={{ nodes, lastEdited: SECOND.id }}
    />
  );
}

describe("essay outline", () => {
  test("use_case_outline_essay", {
    tags: ["feedback-recovery"],
  }, async () => {
    const move = holdAction(vi.mocked(changeOutlineAction));
    const view = await render(shown());
    const intro = page.getByRole(...named("button", INTRO.name));
    const outline = page.getByRole(...named("list", ESSAY_COPY.outline));
    await intro.click();

    await expect.element(outline).not.toHaveTextContent(FIRST.content);

    await view.unmount();
    const reopened = await render(shown());

    await expect.element(intro).toHaveAttribute("aria-expanded", "false");

    await intro.click();

    await expect.element(outline).toMatchTextContent(MARKS_FIRST);
    await expect
      .element(page.getByText(ESSAY_COPY.lastEdited))
      .toBeInTheDocument();
    await expect
      .element(outline.getByText("2 ¶", { exact: true }))
      .toBeVisible();
    await expect
      .element(outline.getByText(ESSAY_COPY.plan, { exact: true }))
      .toBeVisible();

    const handle = page.getByRole(
      ...named("button", REORDER_COPY.reorder(SECOND.content)),
    );
    handle.element().focus();
    await userEvent.keyboard("{ArrowUp}");
    await move.called;

    await expect.element(outline).toMatchTextContent(MAPS_FIRST);

    move.answer({ kind: "destination" });

    await expect
      .element(page.getByRole("alert"))
      .toMatchTextContent(ESSAY_COPY.destinationMissing);
    await expect.element(outline).toMatchTextContent(MARKS_FIRST);
    await expect.element(handle).toHaveFocus();

    const drag = holdAction(vi.mocked(changeOutlineAction));
    await userEvent.dragAndDrop(
      handle,
      outline.getByRole("listitem").filter({ hasText: FLOODS.name }),
    );
    await drag.called;

    await expect.element(outline).toMatchTextContent(FLOODS_FIRST);

    await reopened.rerender(
      shown([INTRO, FIRST, FLOODS, { ...SECOND, parentId: FLOODS.id }]),
    );
    drag.answer({ kind: "saved" });

    await expect.element(page.getByText(ESSAY_COPY.moved)).toBeInTheDocument();
    await expect.element(handle).toHaveFocus();
  });
});
