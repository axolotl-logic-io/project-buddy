import type { JSX } from "react";
import { describe, expect, test, vi } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { ParagraphEditor } from "@/components/essay/paragraph-editor.tsx";
import {
  type CitationCollection,
  type CitationReference,
  citationMarker,
} from "@/essays/citation.ts";
import { saveParagraphAction } from "@/essays/essay-actions.ts";
import { NODE_ID } from "@/essays/outline.ts";
import type { ParagraphView } from "@/essays/paragraph.ts";
import { LIST_ID } from "@/lists/list.ts";
import { ESSAY_COPY as COPY } from "@/ui/copy/essay.ts";
import { ZOTERO_REFERENCE_ID } from "@/zotero/zotero.ts";
import { holdAction } from "../../support/hold-action-test-kit.ts";
import { questIdFixture } from "../../support/id-fixtures.ts";
import { containing, named } from "../../support/stable/named.ts";
import { requireTestCondition } from "../../support/test-condition.ts";

vi.mock(import("next/navigation"), () => import("./router-test-kit.ts"));

const BARRY: CitationReference = {
  id: ZOTERO_REFERENCE_ID.parse(crypto.randomUUID()),
  work: "1:42",
  entry: [
    { text: "Barry, John M. ", italic: false },
    { text: "Rising Tide.", italic: true },
  ],
  defaultText: "Barry",
  href: "https://www.zotero.org/example/items/RISING",
  buried: false,
};
const BURIED: CitationReference = {
  ...BARRY,
  id: ZOTERO_REFERENCE_ID.parse(crypto.randomUUID()),
  work: "1:43",
  defaultText: "K. Barry",
  entry: [{ text: "Barry, Kathleen. Levee Camps.", italic: false }],
  buried: true,
};
const COLLECTIONS: readonly CitationCollection[] = [
  {
    id: LIST_ID.parse(crypto.randomUUID()),
    name: "Flood sources",
    references: [BARRY, BURIED],
  },
  {
    id: LIST_ID.parse(crypto.randomUUID()),
    name: "History",
    references: [
      { ...BARRY, id: ZOTERO_REFERENCE_ID.parse(crypto.randomUUID()) },
    ],
  },
];
const QUEST = questIdFixture();
const ESSAY = LIST_ID.parse(crypto.randomUUID());
const TOO_LONG = 81;
const PROSE = "The water rose.";
const PARAGRAPH: ParagraphView = {
  id: NODE_ID.parse(crypto.randomUUID()),
  topic: "Floods",
  text: PROSE,
  version: 0,
  citations: [],
};

function editor(
  current: ParagraphView,
  collections = COLLECTIONS,
): JSX.Element {
  return (
    <ParagraphEditor
      address={{ questId: QUEST, essayId: ESSAY }}
      title="Floods and memory"
      target={{ id: current.id }}
      view={{
        paragraphs: [current],
        current,
        index: 0,
        topic: current.topic,
        topicId: null,
        topics: [],
        canJoin: false,
        collections,
      }}
    />
  );
}

describe("essay citations", () => {
  test("use_case_insert_citation", { tags: ["product-outcome"] }, async () => {
    const rendered = await render(editor(PARAGRAPH, []));
    const cite = page.getByRole(...named("button", COPY.cite));
    const picker = page.getByRole(...named("dialog", COPY.citationPicker));
    await cite.click();

    await expect
      .element(picker.getByText(COPY.noCitationCollections))
      .toBeVisible();

    await rendered.unmount();

    const text = `${PROSE} Towns waited.`;
    await render(editor({ ...PARAGRAPH, text }));
    const field = page.getByRole(...named("textbox", COPY.paragraphText));
    field.element().focus();
    const prose = field.element().firstChild;
    requireTestCondition(
      prose instanceof Text,
      "The paragraph has no prose to place the cursor in",
    );
    document.getSelection()?.collapse(prose, PROSE.length);
    await cite.click();
    const search = picker.getByRole(...named("searchbox", COPY.citationSearch));
    const work = picker.getByRole(
      ...named("button", containing("Rising Tide")),
    );
    const buried = picker.getByRole(
      ...named("button", containing("Levee Camps")),
    );

    await expect.element(search).toHaveFocus();
    await expect.element(work).toBeVisible();
    await expect.element(buried).not.toBeInTheDocument();

    await search.fill("barry");

    await expect.element(picker.getByText(COPY.buriedMatches(1))).toBeVisible();

    await picker.getByRole(...named("button", COPY.showBuried)).click();

    await expect.element(buried).toBeVisible();

    await work.click();

    const chip = field.getByRole(
      ...named("button", COPY.citationName("Barry")),
    );

    await expect.element(chip).toBeVisible();
    await expect
      .element(field)
      .toHaveTextContent(`${PROSE}[Barry] Towns waited.`);
    await expect.element(field).toHaveFocus();

    await userEvent.keyboard("{Backspace}");

    await expect.element(chip).not.toBeInTheDocument();
    await expect.element(field).toHaveTextContent(text);

    const clipboard = new DataTransfer();
    clipboard.setData("text/plain", " Plain paste.");
    clipboard.setData("text/html", "<strong>Rich paste.</strong>");
    field.element().dispatchEvent(
      new ClipboardEvent("paste", {
        bubbles: true,
        cancelable: true,
        clipboardData: clipboard,
      }),
    );

    await expect
      .element(field)
      .toHaveTextContent(`${PROSE} Plain paste. Towns waited.`);
    await expect
      .element(field.getByText("Rich paste."))
      .not.toBeInTheDocument();
  });

  test("use_case_edit_citation", { tags: ["keyboard-focus"] }, async () => {
    const id = crypto.randomUUID();
    const original = {
      id,
      text: "Barry",
      defaultText: "Barry",
      ownText: null,
      entry: BARRY.entry,
      href: BARRY.href,
      referenceId: BARRY.id,
    };
    const cited = {
      ...PARAGRAPH,
      text: `${PROSE} ${citationMarker(id)}`,
      citations: [original],
    };
    const rendered = await render(editor(cited));
    const sheet = page.getByRole(...named("dialog", COPY.citation));
    const ownText = sheet.getByRole(...named("textbox", COPY.citationText));
    const done = sheet.getByRole(...named("button", COPY.citationDone));
    const chip = page.getByRole(...named("button", COPY.citationName("Barry")));
    chip.element().focus();
    await userEvent.keyboard("{Enter}");

    await expect.element(ownText).toHaveFocus();
    await expect
      .element(sheet.getByRole(...named("link", COPY.openInZotero)))
      .toHaveAttribute("href", BARRY.href ?? "");

    await ownText.fill("x".repeat(TOO_LONG));
    await done.click();

    await expect
      .element(sheet.getByRole("alert"))
      .toHaveTextContent(COPY.citationLength);

    await ownText.fill("Barry 112");
    await done.click();
    const custom = page.getByRole(
      ...named("button", COPY.citationName("Barry 112")),
    );

    await expect.element(custom).toHaveFocus();

    const action = holdAction(vi.mocked(saveParagraphAction));
    await page.getByRole(...named("button", COPY.save)).click();

    await expect(action.called).resolves.toMatchObject([
      { change: { citations: [{ id, ownText: "Barry 112" }] } },
    ]);

    const current = {
      ...cited,
      version: 1,
      citations: [{ ...original, text: "Barry 112", ownText: "Barry 112" }],
    };
    action.answer({
      kind: "saved",
      current,
      previous: undefined,
      next: undefined,
    });

    await expect.element(page.getByText(COPY.paragraphSaved)).toBeVisible();

    await custom.click();
    await ownText.fill("");
    await done.click();

    await expect.element(chip).toBeVisible();

    await rendered.unmount();

    await render(
      editor({
        ...current,
        citations: current.citations.map((citation) => ({
          ...citation,
          referenceId: null,
        })),
      }),
    );
    const missing = page.getByRole(
      ...named(
        "button",
        COPY.missingCitationName(COPY.citationName("Barry 112")),
      ),
    );

    await expect
      .element(missing)
      .toHaveTextContent("[Barry 112] · no longer in Zotero");

    await missing.click();

    await expect
      .element(sheet.getByText(COPY.noLongerInZotero, { exact: true }))
      .toBeVisible();

    await sheet.getByRole(...named("button", COPY.replaceCitation)).click();
    const picker = page.getByRole(...named("dialog", COPY.citationPicker));
    await picker
      .getByRole(...named("button", containing("Rising Tide")))
      .click();

    await expect.element(chip).toBeVisible();

    await chip.click();
    await sheet.getByRole(...named("button", COPY.remove)).click();

    await expect.element(chip).not.toBeInTheDocument();
  });
});
