import { describe, expect, test, vi } from "vitest";
import { page } from "vitest/browser";
import { render } from "vitest-browser-react";
import { ParagraphEditor } from "@/components/essay/paragraph-editor.tsx";
import { changeOutlineAction } from "@/essays/essay-actions.ts";
import { NODE_ID, type OutlineNode } from "@/essays/outline.ts";
import type { ParagraphView } from "@/essays/paragraph.ts";
import { LIST_ID } from "@/lists/list.ts";
import { ESSAY_COPY as COPY } from "@/ui/copy/essay.ts";
import { holdAction } from "../../support/hold-action-test-kit.ts";
import { questIdFixture } from "../../support/id-fixtures.ts";
import { chooseOption } from "../../support/stable/combobox.browser.ts";
import { named } from "../../support/stable/named.ts";
import { refresh } from "./router-test-kit.ts";

vi.mock(import("next/navigation"), () => import("./router-test-kit.ts"));

const QUEST = questIdFixture();
const ESSAY = LIST_ID.parse(crypto.randomUUID());
const FLOODS: OutlineNode = {
  id: NODE_ID.parse(crypto.randomUUID()),
  kind: "topic",
  parentId: null,
  name: "Floods",
};
const AFTERMATH: OutlineNode = {
  id: NODE_ID.parse(crypto.randomUUID()),
  kind: "topic",
  parentId: null,
  name: "Aftermath",
};
const current: ParagraphView = {
  id: NODE_ID.parse(crypto.randomUUID()),
  topic: "Floods",
  text: "The roads closed.",
  version: 0,
  citations: [],
};

describe("paragraph editor", () => {
  test("moves the open paragraph to another topic", async () => {
    const move = holdAction(vi.mocked(changeOutlineAction));
    await render(
      <ParagraphEditor
        address={{ questId: QUEST, essayId: ESSAY }}
        title="Rivers Remembered"
        target={{ id: current.id }}
        view={{
          paragraphs: [current],
          current,
          index: 0,
          topic: current.topic,
          topicId: FLOODS.id,
          topics: [FLOODS, AFTERMATH],
          canJoin: false,
          collections: [],
        }}
      />,
    );
    const open = page.getByRole(...named("button", COPY.moveTo));
    await open.click();
    const destination = page.getByRole(...named("combobox", COPY.destination));

    await expect.element(destination).toHaveFocus();
    await expect.element(destination).toHaveValue(FLOODS.name);

    await chooseOption(destination, AFTERMATH.name);
    await page
      .getByRole(...named("dialog", COPY.moveTo))
      .getByRole(...named("button", COPY.save))
      .click();
    const [request] = await move.called;

    expect(request).toMatchObject({
      change: {
        kind: "move",
        id: current.id,
        to: { parentId: AFTERMATH.id },
      },
    });

    move.answer({ kind: "saved" });

    await expect.element(page.getByText(COPY.moved)).toBeInTheDocument();
    await expect.element(open).toHaveFocus();
    expect(refresh).toHaveBeenCalledExactlyOnceWith();
  });
});
