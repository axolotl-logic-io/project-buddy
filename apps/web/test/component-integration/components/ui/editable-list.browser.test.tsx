import { describe, expect, test, vi } from "vitest";
import { page } from "vitest/browser";
import { render } from "vitest-browser-react";
import {
  EditableList,
  EditableListRow,
  EditableListScope,
} from "@/components/ui/editable-list.tsx";
import type { EditorOptions } from "@/components/ui/editable-list-contract.ts";
import { EDITABLE_LIST_COPY } from "@/ui/copy/editable-list.ts";
import { named } from "../../../support/stable/named.ts";

const CLAY_ACTIONS = "Clay actions";

const EDITOR: EditorOptions = {
  label: "Text",
  save: "Save",
  cancel: "Cancel",
  placeholder: "Text",
  maxLength: 120,
  validate: (text: string): { text: string } => ({ text }),
};

describe("editable list", () => {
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
    await page.getByRole(...named("button", "Edit ink “Ink”")).click();
    const field = page.getByRole(...named("textbox", EDITOR.label));
    await field.fill("Try ink");
    await page.getByRole(...named("button", EDITOR.save)).click();

    await expect
      .element(page.getByRole("alert"))
      .toHaveTextContent(EDITABLE_LIST_COPY.saveFailed);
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
    const saveSecond = vi.fn<(text: string) => Promise<boolean>>(
      (text: string): Promise<boolean> => {
        waitingForSecond.resolve(text);
        return Promise.resolve(true);
      },
    );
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
            actionsLabel={CLAY_ACTIONS}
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
      .getByRole(...named("button", EDITABLE_LIST_COPY.edit("Edit ink", "Ink")))
      .click();
    await page.getByRole(...named("textbox", EDITOR.label)).fill("Try ink");
    await page
      .getByRole(
        ...named("button", EDITABLE_LIST_COPY.edit("Edit clay", "Clay")),
      )
      .click();
    const clay = page.getByRole("listitem").filter({
      has: page.getByRole(...named("button", CLAY_ACTIONS)),
    });
    await clay.getByRole(...named("textbox", EDITOR.label)).fill("Try clay");
    const outside = page.getByRole(...named("textbox", "Outside the list"));
    await outside.click();

    expect(saveFirst).toHaveBeenCalledExactlyOnceWith("Try ink");
    expect(saveSecond).not.toHaveBeenCalled();

    firstSave.resolve(true);

    await expect(waitingForSecond.promise).resolves.toBe("Try clay");
    await expect
      .element(page.getByRole(...named("textbox", EDITOR.label)))
      .not.toBeInTheDocument();
    await expect.element(outside).toHaveFocus();
  });
});
