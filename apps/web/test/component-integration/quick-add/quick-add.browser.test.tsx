import { chooseOption } from "../../support/stable/combobox.browser.ts";
// Quick Add with controlled replies at its I/O boundary. The built-site
// Quick Add flow checks persistence through the real Server Action.

import { usePathname } from "next/navigation";
import type { ComponentProps, JSX } from "react";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { dayWords } from "@/components/date-words.ts";
import { AccountLinks, PageHeader } from "@/components/page-header.tsx";
import { QuickAdd } from "@/components/quick-add.tsx";
import { SitePanel } from "@/components/site-panel.tsx";
import type { QuickAddQuest, QuickAddRequest } from "@/lists/quick-add.ts";
import { DATES_COPY } from "@/ui/copy/dates.ts";
import { LISTS_COPY } from "@/ui/copy/lists.ts";
import { QUEST_SHARING_COPY } from "@/ui/copy/quest-members.ts";
import { QUICK_ADD_COPY } from "@/ui/copy/quick-add.ts";
import { SITE_COPY } from "@/ui/copy/site.ts";
import { quickAdd } from "../../support/parts/quick-add/browser.ts";
import {
  closePanel,
  openPanel,
  panelButton,
  sitePanel,
} from "../../support/parts/site-panel/browser.ts";
import {
  LAPTOP_VIEWPORT,
  PHONE_VIEWPORT,
  setViewport,
  tabForward,
} from "../../support/stable/browser.ts";
import { containing, named } from "../../support/stable/named.ts";
import { FOX_QUEST } from "../app/(workspace)/page-fixtures.ts";
import { applyTheme } from "../themes/theme-test-kit.ts";

const TODAY = "2026-11-30";

const LISTS: QuickAddQuest["lists"] = [
  { id: "6b778253-0b8a-4c2f-9072-3768bccb3e56", name: "Plans", type: "task" },
  {
    id: "ddd24b82-23a2-4b82-80c5-886b70093227",
    name: "Sketches",
    type: "plain",
  },
  {
    id: "0f4f3c38-6a55-4d8e-9a43-0f8f7f1f6d21",
    name: "Deadlines",
    type: "date",
  },
];

const OTHER_QUEST: QuickAddQuest = {
  id: "22222222-2222-4222-8222-222222222222",
  name: "Kiln",
  lists: LISTS,
  sharing: { kind: "private" },
  today: TODAY,
};
const JOINED_QUEST: QuickAddQuest = {
  id: "33333333-3333-4333-8333-333333333333",
  name: "Kiln",
  lists: LISTS,
  sharing: { kind: "joined", owner: "Rowan" },
  today: TODAY,
};

vi.mock(
  import("next/navigation"),
  () => import("../components/router-test-kit.ts"),
);

type QuickAddInputs = ComponentProps<typeof QuickAdd>;
type QuickAddResult = Awaited<ReturnType<QuickAddInputs["saveAction"]>>;

const OFFERED: readonly QuickAddQuest[] = [
  OTHER_QUEST,
  {
    id: FOX_QUEST.id,
    name: FOX_QUEST.name,
    sharing: FOX_QUEST.sharing,
    lists: LISTS,
    today: TODAY,
  },
];

function quickAddHeader({
  loadAction = async (): Promise<readonly QuickAddQuest[]> => OFFERED,
  saveAction = async (): Promise<QuickAddResult> => ({ kind: "saved" }),
}: Partial<QuickAddInputs>): JSX.Element {
  const add = <QuickAdd loadAction={loadAction} saveAction={saveAction} />;
  return (
    <PageHeader panel={<SitePanel links={<AccountLinks quickAdd={add} />} />} />
  );
}

async function openQuickAdd(
  inputs: Partial<QuickAddInputs> = {},
  options: { readonly loading?: boolean } = {},
): Promise<void> {
  await render(quickAddHeader(inputs));
  await quickAdd.open(options);
}

describe("Quick Add", () => {
  beforeEach(() => {
    applyTheme("parchment");
  });

  describe("use_case_quick_add", () => {
    test("shows pending and saved feedback and keeps the chosen quest and list", {
      tags: ["feedback-recovery"],
    }, async () => {
      vi.mocked(usePathname).mockReturnValue(`/quests/${FOX_QUEST.id}`);
      const reply = Promise.withResolvers<QuickAddResult>();
      await openQuickAdd({ saveAction: () => reply.promise });

      const dialog = quickAdd.dialog();

      await expect.element(dialog).toBeVisible();
      await expect.element(sitePanel()).not.toBeInTheDocument();

      const quest = quickAdd.quest();

      await expect.element(quest).toHaveValue(FOX_QUEST.name);

      const text = quickAdd.text();
      await quickAdd.submitButton().click();

      await expect
        .element(text)
        .toHaveAccessibleDescription(
          containing(QUICK_ADD_COPY.problem("empty")),
        );
      await expect.element(text).toHaveFocus();

      const list = quickAdd.list();
      await list.fill("Sketch");

      await expect
        .element(page.getByRole(...named("option", "Sketches")))
        .toHaveAccessibleDescription(LISTS_COPY.types.plain);

      await userEvent.keyboard("{ArrowDown}");
      await userEvent.keyboard("{Enter}");

      await expect.element(list).toHaveValue("Sketches");

      await text.fill("Glaze the blue bowl");
      await quickAdd.submitButton().click();

      await expect
        .element(dialog.getByRole(...named("button", QUICK_ADD_COPY.saving)))
        .toBeDisabled();
      await expect.element(text).toHaveFocus();
      await expect
        .element(dialog.getByRole(...named("status", "")))
        .toHaveTextContent(
          QUICK_ADD_COPY.savedToList(FOX_QUEST.name, "Sketches"),
        );
      await expect.element(text).toHaveValue("");

      reply.resolve({ kind: "saved" });

      await expect.element(quickAdd.submitButton()).toBeEnabled();
      await expect
        .element(dialog.getByRole(...named("status", "")))
        .toHaveTextContent(
          QUICK_ADD_COPY.savedToList(FOX_QUEST.name, "Sketches"),
        );
      await expect.element(text).toHaveValue("");
      await expect.element(quest).toHaveValue(FOX_QUEST.name);
      await expect.element(list).toHaveValue("Sketches");
      await expect.element(text).toHaveFocus();

      await userEvent.keyboard("{Escape}");

      await expect.element(dialog).not.toBeInTheDocument();
      await expect.element(panelButton()).toHaveFocus();
    });

    test("into a Dates list, Add moves to the Date step, whose Back keeps the text and whose Add date sends the day", {
      tags: ["keyboard-focus"],
    }, async () => {
      vi.mocked(usePathname).mockReturnValue(`/quests/${FOX_QUEST.id}`);
      const sent: QuickAddRequest[] = [];
      await openQuickAdd({
        saveAction: (request: QuickAddRequest): Promise<QuickAddResult> => {
          sent.push(request);
          return Promise.resolve({ kind: "saved" });
        },
      });
      const dialog = quickAdd.dialog();
      const text = quickAdd.text();
      await chooseOption(quickAdd.list(), "Deadlines");
      await text.fill("Grant deadline");
      // The status region stays mounted through the Date step, so it
      // announces the save when Add date returns to the text.
      const region = dialog.getByRole(...named("status", "")).element();
      await quickAdd.submitButton().click();

      // The Date step, in the same dialog, starts on the quest's today.
      const step = dialog.getByRole(
        ...named("group", DATES_COPY.quickAdd.step),
      );

      await expect.element(step).toBeVisible();
      await expect.element(text).not.toBeInTheDocument();
      await expect.element(dialog.getByText("Grant deadline")).toBeVisible();
      await expect
        .element(
          step.getByRole(...named("button", dayWords(TODAY, TODAY).name)),
        )
        .toHaveFocus();
      expect(sent).toStrictEqual([]);

      // Back keeps the text, which takes focus.
      await dialog
        .getByRole(...named("button", DATES_COPY.quickAdd.back))
        .click();

      await expect.element(text).toHaveValue("Grant deadline");
      await expect.element(text).toHaveFocus();

      await quickAdd.submitButton().click();
      const next = step.getByRole(
        ...named("button", DATES_COPY.dialog.nextMonth),
      );
      await next.click();
      await next.click();
      await step
        .getByRole(...named("button", dayWords("2027-01-15", TODAY).name))
        .click();
      await dialog.getByRole(...named("button", DATES_COPY.dialog.add)).click();

      await expect
        .element(dialog.getByRole(...named("status", "")))
        .toHaveTextContent(
          QUICK_ADD_COPY.savedToList(FOX_QUEST.name, "Deadlines"),
        );
      expect(dialog.getByRole(...named("status", "")).element()).toBe(region);
      await expect.element(text).toHaveValue("");
      await expect.element(text).toHaveFocus();
      expect(sent).toStrictEqual([
        {
          questId: FOX_QUEST.id,
          listId: "0f4f3c38-6a55-4d8e-9a43-0f8f7f1f6d21",
          text: "Grant deadline",
          day: "2027-01-15",
        },
      ]);
    });

    test("a refused date keeps its chosen day for retry, and the next date starts on today", {
      tags: ["feedback-recovery"],
    }, async () => {
      vi.mocked(usePathname).mockReturnValue(`/quests/${FOX_QUEST.id}`);
      const save =
        vi.fn<(request: QuickAddRequest) => Promise<QuickAddResult>>();
      save.mockResolvedValueOnce({ kind: "problem", text: "Try again." });
      save.mockResolvedValueOnce({ kind: "saved" });
      await openQuickAdd({ saveAction: save });
      const dialog = quickAdd.dialog();
      const text = quickAdd.text();
      const saveDate = dialog.getByRole(
        ...named("button", DATES_COPY.dialog.add),
      );
      const chosenDay = "2026-11-29";
      const day = dialog.getByRole(
        ...named("button", dayWords(chosenDay, TODAY).name),
      );
      await chooseOption(quickAdd.list(), "Deadlines");
      await text.fill("Grant deadline");
      await quickAdd.submitButton().click();
      await day.click();
      await saveDate.click();

      await expect
        .element(dialog.getByRole("alert"))
        .toHaveTextContent("Try again.");
      await expect.element(text).toHaveValue("Grant deadline");

      await quickAdd.submitButton().click();

      await expect.element(day).toHaveFocus();

      await saveDate.click();

      await expect.element(text).toHaveValue("");
      expect(save.mock.calls.map(([request]) => request.day)).toStrictEqual([
        chosenDay,
        chosenDay,
      ]);

      await text.fill("Conference date");
      await quickAdd.submitButton().click();

      await expect
        .element(
          dialog.getByRole(...named("button", dayWords(TODAY, TODAY).name)),
        )
        .toHaveFocus();
    });

    test("into a task list, a task can be added checked off, a choice the next task keeps", async () => {
      vi.mocked(usePathname).mockReturnValue(`/quests/${FOX_QUEST.id}`);
      const sent: QuickAddRequest[] = [];
      await openQuickAdd({
        saveAction: (request: QuickAddRequest): Promise<QuickAddResult> => {
          sent.push(request);
          return Promise.resolve({ kind: "saved" });
        },
      });
      const dialog = quickAdd.dialog();
      const checkedOff = dialog.getByRole(
        ...named("checkbox", QUICK_ADD_COPY.checkedOffLabel),
      );

      // Plans, a task list, is chosen first.
      await expect.element(checkedOff).not.toBeChecked();
      await expect
        .element(checkedOff)
        .toHaveAccessibleDescription(QUICK_ADD_COPY.checkedOffHint);

      await checkedOff.click();
      await dialog
        .getByRole(...named("textbox", QUICK_ADD_COPY.textLabel("task")))
        .fill("Wedge the clay");
      await quickAdd.submitButton().click();

      await expect
        .element(dialog.getByRole(...named("status", "")))
        .toHaveTextContent(
          QUICK_ADD_COPY.savedCheckedOff(FOX_QUEST.name, "Plans"),
        );
      await expect.element(checkedOff).toBeChecked();

      // Other lists take no tasks, so they don't offer it.
      await chooseOption(quickAdd.list(), "Sketches");

      await expect.element(checkedOff).not.toBeInTheDocument();

      await dialog
        .getByRole(...named("textbox", QUICK_ADD_COPY.textLabel("plain")))
        .fill("A blue bowl");
      await quickAdd.submitButton().click();

      await expect
        .element(dialog.getByRole(...named("status", "")))
        .toHaveTextContent(
          QUICK_ADD_COPY.savedToList(FOX_QUEST.name, "Sketches"),
        );
      expect(sent).toStrictEqual([
        {
          questId: FOX_QUEST.id,
          listId: "6b778253-0b8a-4c2f-9072-3768bccb3e56",
          text: "Wedge the clay",
          checkedOff: true,
        },
        {
          questId: FOX_QUEST.id,
          listId: "ddd24b82-23a2-4b82-80c5-886b70093227",
          text: "A blue bowl",
        },
      ]);
    });

    test("opens Quick Add whole once the quests load, with busy feedback and the trail band's animation meanwhile", async () => {
      const offer = Promise.withResolvers<QuickAddQuest[]>();
      await openQuickAdd(
        { loadAction: () => offer.promise },
        { loading: true },
      );

      const item = quickAdd.trigger();

      await expect.element(item).toHaveAttribute("aria-busy", "true");

      // The band animates, but doesn't say a page is loading.
      const band = page.getByRole(...named("region", SITE_COPY.breadcrumbs));

      await expect.element(band).toHaveAttribute("data-loading");
      await expect.element(band).not.toHaveAttribute("aria-busy");

      const bandElement = band.element();
      const dialog = quickAdd.dialog();

      await expect.element(dialog).not.toBeInTheDocument();

      offer.resolve([OTHER_QUEST]);

      await expect.element(quickAdd.text()).toBeVisible();
      await expect.element(sitePanel()).not.toBeInTheDocument();
      // Quick Add hides the band from assistive technology, so it is held
      // from before it opened.
      await expect
        .poll(() => bandElement.hasAttribute("data-loading"))
        .toBe(false);
    });

    test("closing the drawer while quests load leaves Quick Add closed", async () => {
      const offer = Promise.withResolvers<readonly QuickAddQuest[]>();
      const loadAction = vi
        .fn<QuickAddInputs["loadAction"]>()
        .mockReturnValueOnce(offer.promise)
        .mockResolvedValue([OTHER_QUEST]);
      await openQuickAdd({ loadAction }, { loading: true });

      await expect
        .element(quickAdd.trigger())
        .toHaveAttribute("aria-busy", "true");

      await closePanel();
      offer.resolve(OFFERED);

      await expect.element(panelButton()).toHaveFocus();

      await openPanel();

      await expect
        .element(quickAdd.trigger())
        .toHaveAttribute("aria-busy", "false");
      await expect.element(quickAdd.dialog()).not.toBeInTheDocument();

      await quickAdd.trigger().click();

      await expect.element(quickAdd.quest()).toHaveValue(OTHER_QUEST.name);
    });

    test("a failed quest load can be dismissed and retried", async () => {
      const loadAction = vi
        .fn<QuickAddInputs["loadAction"]>()
        .mockRejectedValueOnce(new Error("Connection lost"))
        .mockResolvedValue(OFFERED);
      await openQuickAdd({ loadAction });

      const dialog = quickAdd.dialog();

      await expect
        .element(dialog.getByRole("alert"))
        .toHaveTextContent(QUICK_ADD_COPY.failed);
      await expect.element(quickAdd.text()).not.toBeInTheDocument();

      await userEvent.keyboard("{Escape}");

      await expect.element(dialog).not.toBeInTheDocument();

      await quickAdd.open();

      await expect.element(quickAdd.text()).toBeVisible();
      await expect.element(dialog.getByRole("alert")).not.toBeInTheDocument();
    });

    test("in the site panel docked beside the page, Quick Add leaves the panel open and returns focus to itself", {
      tags: ["keyboard-focus"],
    }, async () => {
      await setViewport(LAPTOP_VIEWPORT);
      try {
        await render(quickAddHeader({}));
        await openPanel();
        const panel = sitePanel().element();
        const item = quickAdd.trigger();
        await item.click();

        const dialog = quickAdd.dialog();

        await expect.element(dialog).toBeVisible();

        await quickAdd.text().click();

        // Quick Add hides the page from assistive technology, so the panel is
        // held from before it opened.
        expect(
          panel,
          "a click in Quick Add leaves the panel open",
        ).toHaveAttribute("open");

        await userEvent.keyboard("{Escape}");

        await expect.element(dialog).not.toBeInTheDocument();
        await expect.element(sitePanel()).toBeVisible();
        await expect.element(item).toHaveFocus();
      } finally {
        await setViewport(PHONE_VIEWPORT);
      }
    });

    test("a refusal restores the draft and leaves focus ready for a keyboard retry", {
      tags: ["feedback-recovery"],
    }, async () => {
      const first = Promise.withResolvers<QuickAddResult>();
      const retry = Promise.withResolvers<QuickAddResult>();
      const replies = [first.promise, retry.promise];
      await setViewport(PHONE_VIEWPORT);
      await openQuickAdd({
        saveAction: () => {
          const reply = replies.shift();
          if (reply === undefined) {
            throw new Error("Unexpected Quick Add submission");
          }
          return reply;
        },
      });

      const dialog = quickAdd.dialog();

      await expect.element(quickAdd.quest()).toHaveValue(OTHER_QUEST.name);

      const text = quickAdd.text();
      await text.fill("Fire on Friday");
      await quickAdd.submitButton().click();

      await expect.element(text).toHaveValue("");

      first.resolve({ kind: "problem", text: QUICK_ADD_COPY.listUnavailable });

      await expect
        .element(dialog.getByRole("alert"))
        .toHaveTextContent(QUICK_ADD_COPY.listUnavailable);
      await expect.element(text).toHaveValue("Fire on Friday");
      await expect
        .element(dialog.getByRole(...named("status", "")))
        .toHaveTextContent("");

      const save = quickAdd.submitButton();

      await expect.element(text).toHaveFocus();

      // Plans is a task list, so its checked-off choice comes before Add.
      await tabForward();

      await expect
        .element(
          dialog.getByRole(
            ...named("checkbox", QUICK_ADD_COPY.checkedOffLabel),
          ),
        )
        .toHaveFocus();

      await tabForward();

      await expect.element(save).toHaveFocus();

      await userEvent.keyboard("{Enter}");

      await expect
        .element(dialog.getByRole(...named("status", "")))
        .toHaveTextContent(
          QUICK_ADD_COPY.savedToList(OTHER_QUEST.name, "Plans"),
        );

      retry.resolve({ kind: "saved" });

      await expect.element(save).toBeEnabled();
      await expect.element(text).toHaveValue("");
      expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(
        PHONE_VIEWPORT.width,
      );
    });

    test("a failed request leaves a newer draft intact and keeps focus where the user moved it", {
      tags: ["feedback-recovery"],
    }, async () => {
      const reply = Promise.withResolvers<QuickAddResult>();
      await openQuickAdd({ saveAction: () => reply.promise });
      const dialog = quickAdd.dialog();
      const text = quickAdd.text();
      await text.fill("Fire on Friday");
      await quickAdd.submitButton().click();

      await expect.element(text).toHaveValue("");

      await text.fill("Glaze on Saturday");
      const list = quickAdd.list();
      list.element().focus();

      await expect.element(list).toHaveFocus();

      reply.reject(new Error("Connection lost"));

      await expect
        .element(dialog.getByRole("alert"))
        .toHaveTextContent(QUICK_ADD_COPY.failed);
      await expect.element(text).toHaveValue("Glaze on Saturday");
      await expect.element(list).toHaveFocus();
    });

    test("a quest shared with others is marked with its owner, beside a private one of the same name", {
      tags: ["discoverability"],
    }, async () => {
      await openQuickAdd({
        loadAction: async () => [OTHER_QUEST, JOINED_QUEST],
      });

      const quest = quickAdd.quest();

      await quest.click();

      await expect
        .poll(() =>
          page
            .getByRole("option", { includeHidden: true })
            .elements()
            .map((option) => option.textContent),
        )
        .toStrictEqual([
          "Kiln",
          QUEST_SHARING_COPY.option("Kiln", JOINED_QUEST.sharing),
        ]);
      await expect
        .element(
          page.getByRole(
            ...named(
              "option",
              QUEST_SHARING_COPY.option("Kiln", JOINED_QUEST.sharing),
              { includeHidden: true },
            ),
          ),
        )
        .toMatchTextContent("Rowan");
    });

    test("with no Active quest the dialog points to Quests", {
      tags: ["discoverability"],
    }, async () => {
      await openQuickAdd({ loadAction: async () => [] });

      const dialog = quickAdd.dialog();

      await expect
        .element(
          dialog.getByRole(...named("link", QUICK_ADD_COPY.noQuestsLink)),
        )
        .toHaveAttribute("href", "/quests");
      await expect.element(quickAdd.text()).not.toBeInTheDocument();
    });
  });
});
