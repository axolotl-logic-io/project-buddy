import { describe, expect, test, vi } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { PageHeader } from "@/components/page-header.tsx";
import { TrailBand } from "@/components/trail-band.tsx";
import { TrailRename } from "@/components/trail-rename.tsx";
import { LIST_ID } from "@/lists/list.ts";
import { renameListAction } from "@/lists/rename-list-action.ts";
import { renameQuestAction } from "@/quests/rename-quest-action.ts";
import { LISTS_COPY } from "@/ui/copy/lists.ts";
import { QUEST_COPY } from "@/ui/copy/quests.ts";
import type { RenameSubject } from "@/ui/rename-state.ts";
import { settled } from "../../support/stable/browser.ts";
import { named } from "../../support/stable/named.ts";
import { FOX_QUEST } from "../app/(workspace)/page-fixtures.ts";

// The header reads the experience total for feedback after saves.
vi.mock(
  import("@/experience/experience-store.ts"),
  () => import("../experience/experience-store-test-kit.ts"),
);

vi.mock(
  import("@/auth/current-user.ts"),
  () => import("../auth/current-user-test-kit.ts"),
);

const FOX: RenameSubject = {
  kind: "quest",
  id: FOX_QUEST.id,
  name: FOX_QUEST.name,
};
const DEN_CHORES: RenameSubject = {
  kind: "list",
  questId: FOX_QUEST.id,
  id: LIST_ID.parse(crypto.randomUUID()),
  name: "Den chores",
};

// The quest's title is the trail band's heading, which the saved title
// reaches through the action's page refresh. Rename's editor starts from the
// latest title.
function rename(): ReturnType<typeof page.getByRole> {
  return page.getByRole(...named("button", QUEST_COPY.rename));
}
function field(): ReturnType<typeof page.getByRole> {
  return page.getByRole(...named("textbox", QUEST_COPY.titleLabel));
}

describe("use_case_rename_quest", () => {
  test("saves with Enter and returns focus to Rename", {
    tags: ["keyboard-focus"],
  }, async () => {
    vi.mocked(renameQuestAction).mockResolvedValue({
      kind: "saved",
      name: "Fox den",
    });
    await render(<TrailRename subject={FOX} />);
    await rename().click();

    await expect.element(field()).toHaveFocus();
    await expect.element(field()).toHaveValue(FOX_QUEST.name);

    await field().fill("Fox den");
    await userEvent.keyboard("{Enter}");

    await expect.element(rename()).toHaveFocus();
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
    await render(<TrailRename subject={FOX} />);
    await rename().click();
    await field().fill("Discard me");
    await dismiss();

    await expect.element(rename()).toHaveFocus();
    expect(renameQuestAction).not.toHaveBeenCalled();

    await rename().click();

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
      await render(<TrailRename subject={FOX} />);
      await rename().click();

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
    await render(<TrailRename subject={FOX} />);
    await rename().click();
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

    await expect.element(rename()).toHaveFocus();
  });
});

describe("use_case_quest_lists", () => {
  test("a list's pencil renames that list and returns focus to it", {
    tags: ["keyboard-focus"],
  }, async () => {
    vi.mocked(renameListAction).mockResolvedValue({
      kind: "saved",
      name: "Burrow chores",
    });
    await render(<TrailRename subject={DEN_CHORES} />);
    const pencil = page.getByRole(...named("button", LISTS_COPY.rename.open));
    const name = page.getByRole(...named("textbox", LISTS_COPY.rename.label));
    await pencil.click();

    await expect.element(name).toHaveFocus();
    await expect.element(name).toHaveValue(DEN_CHORES.name);

    await name.fill("Burrow chores");
    await userEvent.keyboard("{Enter}");

    await expect.element(pencil).toHaveFocus();
    await expect
      .element(page.getByRole("status"))
      .toHaveTextContent(LISTS_COPY.rename.saved);

    const [, sent] = vi.mocked(renameListAction).mock.lastCall ?? [];

    expect(sent?.get("questId")).toBe(DEN_CHORES.questId);
    expect(sent?.get("listId")).toBe(DEN_CHORES.id);
    expect(sent?.get("name")).toBe("Burrow chores");
    expect(renameQuestAction).not.toHaveBeenCalled();
  });
});

describe("quest title", () => {
  test("the title band offers an accessible pencil and keeps the name visible while editing", {
    tags: ["discoverability"],
  }, async () => {
    await render(
      <PageHeader
        trail={
          <TrailBand
            items={[
              {
                label: FOX_QUEST.name,
                action: <TrailRename subject={FOX} />,
              },
            ]}
          />
        }
      />,
    );
    const heading = page.getByRole(
      ...named("heading", FOX_QUEST.name, { level: 1 }),
    );

    await expect.element(heading).toBeVisible();
    await expect.element(rename()).toBeVisible();
    expect(rename().element()).toHaveProperty("textContent", "");

    await rename().click();

    await expect.element(page.getByRole("dialog")).toBeVisible();
    await expect.element(field()).toHaveFocus();

    await userEvent.keyboard("{Escape}");

    await expect.element(rename()).toHaveFocus();
  });
});
