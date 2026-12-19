import { GRIMOIRE, ESSAY, INTRO, SECOND, activityFixture, activity2Fixture, essayPageFixture } from "../../../stories/fixtures/components/essay-outline.fixture.tsx";
import React, { type JSX } from "react";
import { describe, expect, test, vi } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { changeOutlineAction } from "@/actions/essays/essay-actions.ts";
import { NODE_ID, type OutlineNode } from "@/shared/domain/essays/outline.ts";
import { ESSAY_COPY } from "@/shared/presentation/copy/essay.ts";
import { REORDER_COPY } from "@/shared/presentation/copy/reorder.ts";
import { usePathname } from "./router-test-kit.ts";
import { holdAction } from "../../support/hold-action-test-kit.ts";
import { dropLineBelow } from "../../support/parts/reorderable-list/browser.ts";
import { boxOfNow } from "../../support/stable/browser.ts";
import { named } from "../../support/stable/named.ts";
import { requireTestCondition } from "../../support/test-condition.ts";

vi.mock(
  import("next/navigation"),
  () => import("./router-test-kit.ts"),
);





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

const NODES: readonly OutlineNode[] = [INTRO, FIRST, SECOND, FLOODS];
const MARKS_FIRST = /Marks on the wall.*Maps of the river/su;
const MAPS_FIRST = /Maps of the river.*Marks on the wall/su;
const FLOODS_FIRST = /Floods.*Maps of the river/su;
const DROP_INSET = 3;
const Activity: typeof React.Activity = React.Activity;

function shown(nodes = NODES): JSX.Element {
  return (
    essayPageFixture({ nodes })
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

    const firstParagraph = outline
      .getByRole("listitem")
      .filter({ hasText: FIRST.content });

    await expect
      .element(firstParagraph.getByText("4", { exact: true }))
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

  test("a folded section counts paragraphs in nested sections", async () => {
    await render(
      shown([
        INTRO,
        FIRST,
        { ...FLOODS, parentId: INTRO.id },
        {
          ...SECOND,
          parentId: FLOODS.id,
        },
      ]),
    );
    const outline = page.getByRole(...named("list", ESSAY_COPY.outline));
    const introduction = outline
      .getByRole("listitem")
      .filter({ hasText: INTRO.name });
    const title = introduction.getByRole(...named("button", INTRO.name));
    const totals = page.getByText("8 words · 2 paragraphs");
    const handle = introduction.getByRole(
      ...named("button", REORDER_COPY.reorder(INTRO.name)),
    );

    expect(boxOfNow(handle).right).toBeLessThanOrEqual(boxOfNow(title).left);

    await title.click();

    await expect
      .element(introduction.getByText("2 ¶", { exact: true }))
      .toBeVisible();
    await expect.element(outline).not.toHaveTextContent(FLOODS.name);
    await expect.element(totals).toBeVisible();
    expect(boxOfNow(totals).bottom).toBeLessThanOrEqual(boxOfNow(outline).top);
  });

  test("dropping below a section previews and places the paragraph after its branch", {
    tags: ["visual-pointer"],
  }, async () => {
    const save = holdAction(vi.mocked(changeOutlineAction));
    const view = await render(shown());
    const outline = page.getByRole(...named("list", ESSAY_COPY.outline));
    const intro = outline.getByRole("listitem").filter({ hasText: INTRO.name });
    const lastChild = outline
      .getByRole("listitem")
      .filter({ hasText: SECOND.content });
    const source = outline.getByRole(
      ...named("button", REORDER_COPY.reorder(FIRST.content)),
    );
    const sectionBox = boxOfNow(intro);
    const childBox = boxOfNow(lastChild);
    const preview = Promise.withResolvers<DOMRect>();
    outline.element().addEventListener(
      "pointerup",
      (): void => {
        try {
          const marker = dropLineBelow(outline.element());
          requireTestCondition(
            marker !== null,
            "There is no line below the drop target",
          );
          preview.resolve(boxOfNow(marker));
        } catch (error) {
          preview.reject(error);
        }
      },
      { capture: true, once: true },
    );

    const [line] = await Promise.all([
      preview.promise,
      userEvent.dragAndDrop(source, intro, {
        targetPosition: { x: 8, y: sectionBox.height - DROP_INSET },
      }),
    ]);

    expect(line.bottom).toBeGreaterThan(sectionBox.bottom);
    expect(line.bottom).toBeGreaterThanOrEqual(childBox.bottom - 2);
    expect(line.left).toBeCloseTo(sectionBox.left);
    await expect(save.called).resolves.toMatchObject([
      {
        change: {
          kind: "move",
          id: FIRST.id,
          to: { parentId: null, before: FLOODS.id },
        },
      },
    ]);

    await view.rerender(
      shown([INTRO, SECOND, { ...FIRST, parentId: null }, FLOODS]),
    );
    save.answer({ kind: "saved" });

    await expect.element(source).toHaveFocus();
  });

  test("dropping below the last child appends inside its section", {
    tags: ["visual-pointer"],
  }, async () => {
    const save = holdAction(vi.mocked(changeOutlineAction));
    const view = await render(shown());
    const outline = page.getByRole(...named("list", ESSAY_COPY.outline));
    const lastChild = outline
      .getByRole("listitem")
      .filter({ hasText: SECOND.content });
    const source = outline.getByRole(
      ...named("button", REORDER_COPY.reorder(FLOODS.name)),
    );

    await userEvent.dragAndDrop(source, lastChild, {
      targetPosition: { x: 8, y: boxOfNow(lastChild).height - DROP_INSET },
    });

    await expect(save.called).resolves.toStrictEqual([
      {
        questId: GRIMOIRE,
        essayId: ESSAY,
        change: {
          kind: "move",
          id: FLOODS.id,
          to: { parentId: INTRO.id, before: undefined },
        },
      },
    ]);

    await view.rerender(
      shown([INTRO, FIRST, SECOND, { ...FLOODS, parentId: INTRO.id }]),
    );
    save.answer({ kind: "saved" });

    await expect.element(source).toHaveFocus();
  });

  test("a late refusal stays with the visit that started the move", {
    tags: ["navigation-context"],
  }, async () => {
    const move = holdAction(vi.mocked(changeOutlineAction));
    const essay = `/grimoires/${GRIMOIRE}`;
    usePathname.mockReturnValue(essay);
    const view = await render(shown());
    const handle = page.getByRole(
      ...named("button", REORDER_COPY.reorder(SECOND.content)),
    );
    handle.element().focus();
    await userEvent.keyboard("{ArrowUp}");
    await move.called;

    const addSection = page.getByRole(...named("button", ESSAY_COPY.section));

    await expect.element(addSection).toBeDisabled();

    usePathname.mockReturnValue("/");
    await view.rerender(shown());
    usePathname.mockReturnValue(essay);
    await view.rerender(shown());
    move.answer({ kind: "destination" });

    await expect.element(addSection).toBeEnabled();
    await expect.element(page.getByRole("alert")).not.toBeInTheDocument();
  });

  test("ignores a late refusal after returning to a cached essay", {
    tags: ["navigation-context"],
  }, async () => {
    const move = holdAction(vi.mocked(changeOutlineAction));
    const essay = shown();
    const view = await render(activityFixture({ Activity, essay }));
    const handle = page.getByRole(
      ...named("button", REORDER_COPY.reorder(SECOND.content)),
    );
    handle.element().focus();
    await userEvent.keyboard("{ArrowUp}");
    await move.called;

    await view.rerender(activity2Fixture({ Activity, essay }));
    await view.rerender(activityFixture({ Activity, essay }));
    move.answer({ kind: "destination" });

    await expect
      .element(page.getByRole(...named("button", ESSAY_COPY.section)))
      .toBeEnabled();
    await expect.element(page.getByRole("alert")).not.toBeInTheDocument();
  });

  test("a section's menu adds a section inside it from a focused name field", async () => {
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
        `/grimoires/${GRIMOIRE}?section=${ESSAY}&paragraph=new&inside=${FLOODS.id}`,
      );

    await page
      .getByRole(...named("menuitem", ESSAY_COPY.insertSectionInside))
      .click();
    const name = page.getByRole(...named("textbox", ESSAY_COPY.sectionName));

    await expect.element(name).toHaveFocus();

    await userEvent.keyboard("Gauges{Enter}");
    const [request] = await add.called;

    expect(request).toMatchObject({
      change: {
        kind: "add",
        inside: FLOODS.id,
        node: { kind: "section", name: "Gauges" },
      },
    });

    add.answer({ kind: "saved" });
  });

  test("+ Paragraph and + Section add at the end of the essay, not in the last edited paragraph's section", async () => {
    const add = holdAction(vi.mocked(changeOutlineAction));
    await render(shown());

    await expect
      .element(page.getByRole(...named("link", ESSAY_COPY.paragraph)))
      .toHaveAttribute(
        "href",
        `/grimoires/${GRIMOIRE}?section=${ESSAY}&paragraph=new`,
      );

    await page.getByRole(...named("button", ESSAY_COPY.section)).click();
    await userEvent.keyboard("Aftermath{Enter}");
    const [request] = await add.called;

    expect(request).toStrictEqual(
      expect.objectContaining({
        change: { kind: "add", node: { kind: "section", name: "Aftermath" } },
      }),
    );

    add.answer({ kind: "saved" });
  });
});
