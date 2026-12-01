import { expect, test, vi } from "vitest";
import { page } from "vitest/browser";
import { render } from "vitest-browser-react";
import {
  EditableList,
  EditableListRow,
  EditableListScope,
} from "@/components/ui/editable-list.tsx";
import type { EditorOptions } from "@/components/ui/editable-list-contract.ts";
import { EDITABLE_LIST_COPY } from "@/ui/copy/editable-list.ts";

const EDITOR: EditorOptions = {
  label: "Text",
  save: "Save",
  cancel: "Cancel",
  placeholder: "Text",
  maxLength: 120,
  validate: (text: string): { text: string } => ({ text }),
};

test("a failed edit says the text could not be saved and keeps the draft", {
  tags: ["feedback-recovery"],
}, async () => {
  function failSave(): Promise<boolean> {
    return Promise.reject(new Error("Save failed"));
  }

  await render(
    <EditableListScope>
      <EditableList label="Ideas">
        <EditableListRow
          id={crypto.randomUUID()}
          text="Ink"
          editor={EDITOR}
          editLabel="Edit ink"
          actionsLabel="Ink actions"
          disabled={false}
          onSave={failSave}
        >
          {null}
        </EditableListRow>
      </EditableList>
    </EditableListScope>,
  );
  await page.getByRole("button", { name: "Edit ink “Ink”" }).click();
  const field = page.getByRole("textbox", { name: "Text" });
  await field.fill("Try ink");
  await page.getByRole("button", { name: "Save" }).click();

  await expect
    .element(page.getByRole("alert"))
    .toHaveTextContent("The text couldn’t be saved. Try again.");
  await expect.element(field).toHaveValue("Try ink");
});

test("a second click-away save waits for the first and leaves focus outside", {
  tags: ["keyboard-focus"],
}, async () => {
  const firstSave = Promise.withResolvers<boolean>();
  const waitingForSecond = Promise.withResolvers<string>();
  const saveFirst = vi
    .fn<(text: string) => Promise<boolean>>()
    .mockReturnValue(firstSave.promise);
  const saveSecond = vi.fn((text: string): Promise<boolean> => {
    waitingForSecond.resolve(text);
    return Promise.resolve(true);
  });
  await render(
    <EditableListScope>
      <EditableList label="Ideas">
        <EditableListRow
          id={crypto.randomUUID()}
          text="Ink"
          editor={EDITOR}
          editLabel="Edit ink"
          actionsLabel="Ink actions"
          disabled={false}
          onSave={saveFirst}
        >
          {null}
        </EditableListRow>
        <EditableListRow
          id={crypto.randomUUID()}
          text="Clay"
          editor={EDITOR}
          editLabel="Edit clay"
          actionsLabel="Clay actions"
          disabled={false}
          onSave={saveSecond}
        >
          {null}
        </EditableListRow>
      </EditableList>
      <input aria-label="Outside the list" />
    </EditableListScope>,
  );
  await page
    .getByRole("button", {
      name: EDITABLE_LIST_COPY.edit("Edit ink", "Ink"),
    })
    .click();
  await page.getByRole("textbox", { name: "Text" }).fill("Try ink");
  await page
    .getByRole("button", {
      name: EDITABLE_LIST_COPY.edit("Edit clay", "Clay"),
    })
    .click();
  await page
    .getByRole("listitem")
    .last()
    .getByRole("textbox", { name: "Text" })
    .fill("Try clay");
  const outside = page.getByRole("textbox", { name: "Outside the list" });
  await outside.click();

  expect(saveFirst).toHaveBeenCalledExactlyOnceWith("Try ink");
  expect(saveSecond).not.toHaveBeenCalled();
  firstSave.resolve(true);

  expect(await waitingForSecond.promise).toBe("Try clay");
  await expect
    .element(page.getByRole("textbox", { name: "Text" }))
    .not.toBeInTheDocument();
  await expect.element(outside).toHaveFocus();
});
