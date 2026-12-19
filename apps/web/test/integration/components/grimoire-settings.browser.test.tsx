import { grimoireSettingsFixture, grimoireSettings2Fixture } from "../../../stories/fixtures/components/grimoire-settings.fixture.tsx";
import { describe, expect, test, vi } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { changeGrimoireStatusAction } from "@/actions/grimoires/grimoire-actions.ts";
import { renameGrimoireAction } from "@/actions/grimoires/rename-grimoire-action.ts";
import { GRIMOIRE_STATUS_COPY } from "@/shared/presentation/copy/grimoire-status.ts";
import { GRIMOIRE_COPY } from "@/shared/presentation/copy/grimoires.ts";
import { settled } from "../../support/stable/browser.ts";
import { named } from "../../support/stable/named.ts";
import { FOX_GRIMOIRE } from "../../../stories/fixtures/app/grimoire-pages.fixture.ts";

function settings(): ReturnType<typeof page.getByRole> {
  return page.getByRole(...named("button", GRIMOIRE_COPY.settings));
}
function field(): ReturnType<typeof page.getByRole> {
  return page.getByRole(...named("textbox", GRIMOIRE_COPY.titleLabel));
}

describe("use_case_rename_grimoire", () => {
  test("saves with Enter and returns focus to the settings gear", {
    tags: ["keyboard-focus"],
  }, async () => {
    vi.mocked(renameGrimoireAction).mockResolvedValue({
      kind: "saved",
      name: "Fox den",
    });
    await render(grimoireSettingsFixture());
    await settings().click();

    await expect.element(field()).toHaveFocus();
    await expect.element(field()).toHaveValue(FOX_GRIMOIRE.name);

    await field().fill("Fox den");
    await userEvent.keyboard("{Enter}");

    await expect.element(settings()).toHaveFocus();
    await expect
      .element(page.getByRole("status"))
      .toHaveTextContent(GRIMOIRE_COPY.titleSaved);

    const [, sent] = vi.mocked(renameGrimoireAction).mock.lastCall ?? [];

    expect(sent?.get("questId")).toBe(FOX_GRIMOIRE.id);
    expect(sent?.get("name")).toBe("Fox den");
  });

  test.each([
    { method: "Escape", dismiss: () => userEvent.keyboard("{Escape}") },
    {
      method: "Cancel",
      dismiss: () =>
        page.getByRole(...named("button", GRIMOIRE_COPY.cancelTitle)).click(),
    },
  ])("$method discards the draft", async ({ dismiss }) => {
    await render(grimoireSettingsFixture());
    await settings().click();
    await field().fill("Discard me");
    await dismiss();

    await expect.element(settings()).toHaveFocus();
    expect(renameGrimoireAction).not.toHaveBeenCalled();

    await settings().click();

    await expect.element(field()).toHaveValue(FOX_GRIMOIRE.name);
  });

  test.each(["A grimoire needs a name.", "Storage is unavailable."])(
    "keeps the draft after %s and allows retry",
    { tags: ["feedback-recovery"] },
    async (message) => {
      vi.mocked(renameGrimoireAction).mockResolvedValue({
        kind: "invalid",
        message,
      });
      await render(grimoireSettingsFixture());
      await settings().click();

      const editor = page.getByRole("dialog");
      await settled(editor, "The quest title editor");

      await field().fill("My draft");
      await page.getByRole(...named("button", GRIMOIRE_COPY.saveTitle)).click();

      await expect.element(page.getByRole("alert")).toHaveTextContent(message);
      await expect.element(field()).toHaveValue("My draft");
      await expect.element(field()).toHaveAttribute("aria-invalid", "true");

      vi.mocked(renameGrimoireAction).mockResolvedValue({
        kind: "saved",
        name: "My draft",
      });
      await settled(editor, "The quest title editor");
      await page.getByRole(...named("button", GRIMOIRE_COPY.saveTitle)).click();

      await expect
        .element(page.getByRole("status"))
        .toHaveTextContent(GRIMOIRE_COPY.titleSaved);
      await expect.element(field()).not.toBeInTheDocument();
    },
  );

  test("pending saves prevent cancellation and duplicate saves", {
    tags: ["feedback-recovery"],
  }, async () => {
    const save =
      Promise.withResolvers<Awaited<ReturnType<typeof renameGrimoireAction>>>();
    vi.mocked(renameGrimoireAction).mockReturnValue(save.promise);
    await render(grimoireSettingsFixture());
    await settings().click();
    await page.getByRole(...named("button", GRIMOIRE_COPY.saveTitle)).click();

    await expect
      .element(page.getByRole(...named("button", GRIMOIRE_COPY.saveTitle)))
      .toBeDisabled();
    await expect
      .element(page.getByRole(...named("button", GRIMOIRE_COPY.cancelTitle)))
      .toBeDisabled();

    field().element().focus();
    await userEvent.keyboard("{Escape}");

    await expect.element(field()).toBeVisible();
    expect(renameGrimoireAction).toHaveBeenCalledTimes(1);

    save.resolve({ kind: "saved", name: FOX_GRIMOIRE.name });

    await expect.element(settings()).toHaveFocus();
  });
});

describe("quest deletion", () => {
  test("settings on Life omit Delete", async () => {
    await render(grimoireSettings2Fixture());
    await settings().click();

    const dialog = page.getByRole(...named("dialog", GRIMOIRE_COPY.settings));

    await expect.element(dialog).toBeVisible();
    await expect
      .element(
        dialog.getByRole(...named("button", GRIMOIRE_STATUS_COPY.delete)),
      )
      .not.toBeInTheDocument();
  });

  test("a refused deletion keeps settings open for retry", {
    tags: ["feedback-recovery"],
  }, async () => {
    vi.mocked(changeGrimoireStatusAction)
      .mockResolvedValueOnce("Quest unavailable.")
      .mockResolvedValueOnce(undefined);
    await render(grimoireSettingsFixture());
    await settings().click();

    const dialog = page.getByRole(...named("dialog", GRIMOIRE_COPY.settings));
    const remove = dialog.getByRole(
      ...named("button", GRIMOIRE_STATUS_COPY.delete),
    );
    await remove.click();

    await expect
      .element(dialog.getByRole("alert"))
      .toHaveTextContent("Quest unavailable.");
    await expect.element(remove).toBeEnabled();

    await remove.click();

    await expect.element(dialog).not.toBeInTheDocument();
    await expect.element(settings()).toHaveFocus();
  });
});
