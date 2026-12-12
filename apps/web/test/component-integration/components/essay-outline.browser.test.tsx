import React, { type JSX } from "react";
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
import { usePathname } from "./router-test-kit.ts";

vi.mock(import("next/navigation"), () => import("./router-test-kit.ts"));

const QUEST = questIdFixture();
const VIEWER = userIdFixture();
const ESSAY = LIST_ID.parse(crypto.randomUUID());
const INTRO: OutlineNode = {
  id: NODE_ID.parse(crypto.randomUUID()),
  kind: "topic",
  parentId: null,
  name: "Introduction",
};
const FLOODS: OutlineNode = {
  id: NODE_ID.parse(crypto.randomUUID()),
  kind: "topic",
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
const Activity: typeof React.Activity = React.Activity;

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
      .element(outline.getByText("0 ¶", { exact: true }))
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

    const floods = page.getByRole(...named("button", FLOODS.name));
    const dropTarget = outline
      .getByRole("listitem")
      .filter({ hasText: FLOODS.name });
    await floods.click();
    const refused = holdAction(vi.mocked(changeOutlineAction));
    await userEvent.dragAndDrop(handle, dropTarget);
    const [request] = await refused.called;
    refused.answer({ kind: "destination" });

    expect(request).toMatchObject({
      change: {
        kind: "move",
        id: SECOND.id,
        to: { parentId: FLOODS.id },
      },
    });
    await expect
      .element(page.getByRole("alert"))
      .toMatchTextContent(ESSAY_COPY.destinationMissing);
    await expect.element(floods).toHaveAttribute("aria-expanded", "false");
    await expect.element(outline).toMatchTextContent(MARKS_FIRST);
    await expect.element(handle).toHaveFocus();

    const drag = holdAction(vi.mocked(changeOutlineAction));
    await userEvent.dragAndDrop(handle, dropTarget);
    await drag.called;

    await reopened.rerender(
      shown([INTRO, FIRST, FLOODS, { ...SECOND, parentId: FLOODS.id }]),
    );
    drag.answer({ kind: "saved" });

    await expect.element(page.getByText(ESSAY_COPY.moved)).toBeInTheDocument();
    await expect.element(floods).toHaveAttribute("aria-expanded", "true");
    await expect.element(outline).toMatchTextContent(FLOODS_FIRST);
    await expect.element(handle).toHaveFocus();
  });

  test("a late refusal stays with the visit that started the move", {
    tags: ["navigation-context"],
  }, async () => {
    const move = holdAction(vi.mocked(changeOutlineAction));
    const essay = `/quests/${QUEST}`;
    usePathname.mockReturnValue(essay);
    const view = await render(shown());
    const handle = page.getByRole(
      ...named("button", REORDER_COPY.reorder(SECOND.content)),
    );
    handle.element().focus();
    await userEvent.keyboard("{ArrowUp}");
    await move.called;

    const addTopic = page.getByRole(...named("button", ESSAY_COPY.topic));

    await expect.element(addTopic).toBeDisabled();

    usePathname.mockReturnValue("/");
    await view.rerender(shown());
    usePathname.mockReturnValue(essay);
    await view.rerender(shown());
    move.answer({ kind: "destination" });

    await expect.element(addTopic).toBeEnabled();
    await expect.element(page.getByRole("alert")).not.toBeInTheDocument();
  });

  test("ignores a late refusal after returning to a cached essay", {
    tags: ["navigation-context"],
  }, async () => {
    const move = holdAction(vi.mocked(changeOutlineAction));
    const essay = shown();
    const view = await render(<Activity mode="visible">{essay}</Activity>);
    const handle = page.getByRole(
      ...named("button", REORDER_COPY.reorder(SECOND.content)),
    );
    handle.element().focus();
    await userEvent.keyboard("{ArrowUp}");
    await move.called;

    await view.rerender(<Activity mode="hidden">{essay}</Activity>);
    await view.rerender(<Activity mode="visible">{essay}</Activity>);
    move.answer({ kind: "destination" });

    await expect
      .element(page.getByRole(...named("button", ESSAY_COPY.topic)))
      .toBeEnabled();
    await expect.element(page.getByRole("alert")).not.toBeInTheDocument();
  });

  test("a topic's menu adds a topic inside it from a focused name field", async () => {
    const add = holdAction(vi.mocked(changeOutlineAction));
    await render(shown());
    await page
      .getByRole(...named("button", ESSAY_COPY.actions(FLOODS.name)))
      .click();

    await expect
      .element(
        page.getByRole(...named("menuitem", ESSAY_COPY.insertParagraphInside)),
      )
      .toHaveAttribute(
        "href",
        `/quests/${QUEST}?section=${ESSAY}&paragraph=new&inside=${FLOODS.id}`,
      );

    await page
      .getByRole(...named("menuitem", ESSAY_COPY.insertTopicInside))
      .click();
    const name = page.getByRole(...named("textbox", ESSAY_COPY.topicName));

    await expect.element(name).toHaveFocus();

    await userEvent.keyboard("Gauges{Enter}");
    const [request] = await add.called;

    expect(request).toMatchObject({
      change: {
        kind: "add",
        inside: FLOODS.id,
        node: { kind: "topic", name: "Gauges" },
      },
    });

    add.answer({ kind: "saved" });
  });

  test("+ Paragraph and + Topic add at the end of the essay, not in the last edited paragraph's topic", async () => {
    const add = holdAction(vi.mocked(changeOutlineAction));
    await render(shown());

    await expect
      .element(page.getByRole(...named("link", ESSAY_COPY.paragraph)))
      .toHaveAttribute(
        "href",
        `/quests/${QUEST}?section=${ESSAY}&paragraph=new`,
      );

    await page.getByRole(...named("button", ESSAY_COPY.topic)).click();
    await userEvent.keyboard("Aftermath{Enter}");
    const [request] = await add.called;

    expect(request).toStrictEqual(
      expect.objectContaining({
        change: { kind: "add", node: { kind: "topic", name: "Aftermath" } },
      }),
    );

    add.answer({ kind: "saved" });
  });
});
