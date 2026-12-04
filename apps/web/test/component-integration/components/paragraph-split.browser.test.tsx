import { describe, expect, test, vi } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { ParagraphEditor } from "@/components/essay/paragraph-editor.tsx";
import { citationMarker } from "@/essays/citation.ts";
import { saveParagraphAction } from "@/essays/essay-actions.ts";
import { NODE_ID } from "@/essays/outline.ts";
import type { ParagraphView } from "@/essays/paragraph.ts";
import { LIST_ID } from "@/lists/list.ts";
import { ESSAY_COPY as COPY } from "@/ui/copy/essay.ts";
import { holdAction } from "../../support/hold-action-test-kit.ts";
import { questIdFixture } from "../../support/id-fixtures.ts";
import { named } from "../../support/stable/named.ts";
import { requireTestCondition } from "../../support/test-condition.ts";

vi.mock(import("next/navigation"), () => import("./router-test-kit.ts"));

const CITATION = crypto.randomUUID();
const current: ParagraphView = {
  id: NODE_ID.parse(crypto.randomUUID()),
  topic: "Floods",
  text: `One. Two ${citationMarker(CITATION)} three. Four.`,
  version: 0,
  citations: [
    {
      id: CITATION,
      text: "Barry",
      defaultText: "Barry",
      ownText: null,
      entry: [],
      href: null,
      referenceId: null,
    },
  ],
};

// Places the caret before the first occurrence of text in the field.
function caretBefore(field: Element, text: string): void {
  const walker = document.createTreeWalker(field, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
    if (node instanceof Text && node.data.includes(text)) {
      document.getSelection()?.collapse(node, node.data.indexOf(text));
      return;
    }
  }
  requireTestCondition(false, `The field has no ${text}`);
}

describe("paragraph split", () => {
  test("blank lines typed into a paragraph split it with its parts in order", async () => {
    await render(
      <ParagraphEditor
        address={{
          questId: questIdFixture(),
          essayId: LIST_ID.parse(crypto.randomUUID()),
        }}
        title="Rivers Remembered"
        target={{ id: current.id }}
        view={{
          paragraphs: [current],
          current,
          index: 0,
          topic: current.topic,
          topicId: null,
          topics: [],
          canJoin: false,
          collections: [],
        }}
      />,
    );
    const field = page.getByRole(...named("textbox", COPY.paragraphText));
    field.element().focus();
    caretBefore(field.element(), " Two");
    await userEvent.keyboard("{Enter}{Enter}");
    caretBefore(field.element(), " Four.");
    await userEvent.keyboard("{Enter}{Enter}");
    const save = holdAction(vi.mocked(saveParagraphAction));
    await page.getByRole(...named("button", COPY.save)).click();

    await expect(save.called).resolves.toMatchObject([
      {
        change: {
          text: `One.\n\n Two ${citationMarker(CITATION)} three.\n\n Four.`,
        },
      },
    ]);
  });
});
