import { describe, expect, test, vi } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { QuestSettings } from "@/components/quest-settings.tsx";
import { renameQuestAction } from "@/quests/rename-quest-action.ts";
import { QUEST_COPY } from "@/ui/copy/quests.ts";
import { settled } from "../../support/stable/browser.ts";
import { named } from "../../support/stable/named.ts";
import { FOX_QUEST } from "../app/(workspace)/page-fixtures.ts";

function settings(): ReturnType<typeof page.getByRole> {
  return page.getByRole(...named("button", QUEST_COPY.settings));
}
function field(): ReturnType<typeof page.getByRole> {
  return page.getByRole(...named("textbox", QUEST_COPY.titleLabel));
}

describe("use_case_rename_quest", () => {
  test("saves with Enter and returns focus to the settings gear", {
    tags: ["keyboard-focus"],
  }, async () => {
    vi.mocked(renameQuestAction).mockResolvedValue({
      kind: "saved",
      name: "Fox den",
    });
    await render(
      <QuestSettings questId={FOX_QUEST.id} name={FOX_QUEST.name} />,
    );
    await settings().click();

    await expect.element(field()).toHaveFocus();
    await expect.element(field()).toHaveValue(FOX_QUEST.name);

    await field().fill("Fox den");
    await userEvent.keyboard("{Enter}");

    await expect.element(settings()).toHaveFocus();
    await expect
      .element(page.getByRole("status"))
      .toHaveTextContent(QUEST_COPY.titleSaved);

    const [, sent] = vi.mocked(renameQuestAction).mock.lastCall ?? [];

    expect(sent?.get("questId")).toBe(FOX_QUEST.id);
    expect(sent?.get("name")).toBe("Fox den");
  });

  test.each([
    { method: "Escape", dismiss: () => userEvent.keyboard("{Escape}") },
    {
      method: "Cancel",
      dismiss: () =>
        page.getByRole(...named("button", QUEST_COPY.cancelTitle)).click(),
    },
  ])("$method discards the draft", async ({ dismiss }) => {
    await render(
      <QuestSettings questId={FOX_QUEST.id} name={FOX_QUEST.name} />,
    );
    await settings().click();
    await field().fill("Discard me");
    await dismiss();

    await expect.element(settings()).toHaveFocus();
    expect(renameQuestAction).not.toHaveBeenCalled();

    await settings().click();

    await expect.element(field()).toHaveValue(FOX_QUEST.name);
  });

  test.each(["A quest needs a name.", "Storage is unavailable."])(
    "keeps the draft after %s and allows retry",
    { tags: ["feedback-recovery"] },
    async (message) => {
      vi.mocked(renameQuestAction).mockResolvedValue({
        kind: "invalid",
        message,
      });
      await render(
        <QuestSettings questId={FOX_QUEST.id} name={FOX_QUEST.name} />,
      );
      await settings().click();

      const editor = page.getByRole("dialog");
      await settled(editor, "The quest title editor");

      await field().fill("My draft");
      await page.getByRole(...named("button", QUEST_COPY.saveTitle)).click();

      await expect.element(page.getByRole("alert")).toHaveTextContent(message);
      await expect.element(field()).toHaveValue("My draft");
      await expect.element(field()).toHaveAttribute("aria-invalid", "true");

      vi.mocked(renameQuestAction).mockResolvedValue({
        kind: "saved",
        name: "My draft",
      });
      await settled(editor, "The quest title editor");
      await page.getByRole(...named("button", QUEST_COPY.saveTitle)).click();

      await expect
        .element(page.getByRole("status"))
        .toHaveTextContent(QUEST_COPY.titleSaved);
      await expect.element(field()).not.toBeInTheDocument();
    },
  );

  test("pending saves prevent cancellation and duplicate saves", {
    tags: ["feedback-recovery"],
  }, async () => {
    const save =
      Promise.withResolvers<Awaited<ReturnType<typeof renameQuestAction>>>();
    vi.mocked(renameQuestAction).mockReturnValue(save.promise);
    await render(
      <QuestSettings questId={FOX_QUEST.id} name={FOX_QUEST.name} />,
    );
    await settings().click();
    await page.getByRole(...named("button", QUEST_COPY.saveTitle)).click();

    await expect
      .element(page.getByRole(...named("button", QUEST_COPY.saveTitle)))
      .toBeDisabled();
    await expect
      .element(page.getByRole(...named("button", QUEST_COPY.cancelTitle)))
      .toBeDisabled();

    field().element().focus();
    await userEvent.keyboard("{Escape}");

    await expect.element(field()).toBeVisible();
    expect(renameQuestAction).toHaveBeenCalledTimes(1);

    save.resolve({ kind: "saved", name: FOX_QUEST.name });

    await expect.element(settings()).toHaveFocus();
  });
});
