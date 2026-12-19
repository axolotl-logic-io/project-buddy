import { quickAddFixture, pageHeaderFixture } from "../../../stories/fixtures/quick-add/quick-add.fixture.tsx";
import { chooseOption } from "../../support/stable/combobox.browser.ts";
// Quick Add with controlled replies at its I/O boundary. The built-site
// Quick Add flow checks persistence through the real Server Action.

import { usePathname } from "next/navigation";
import type { ComponentProps, JSX } from "react";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { QuickAdd } from "@/client/features/quick-add/quick-add.tsx";
import type {
  QuickAddGrimoire,
  QuickAddRequest,
} from "@/shared/domain/passages/quick-add.ts";
import { DATES_COPY } from "@/shared/presentation/copy/dates.ts";
import { GRIMOIRE_SHARING_COPY } from "@/shared/presentation/copy/grimoire-members.ts";
import { PASSAGES_COPY } from "@/shared/presentation/copy/passages.ts";
import { QUICK_ADD_COPY } from "@/shared/presentation/copy/quick-add.ts";
import { SITE_COPY } from "@/shared/presentation/copy/site.ts";
import { dayWords } from "@/shared/presentation/dates/date-words.ts";
import { applyTheme } from "../themes/theme-test-kit.ts";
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
import { FOX_GRIMOIRE } from "../../../stories/fixtures/app/grimoire-pages.fixture.ts";

const TODAY = "2026-11-30";

const PASSAGES: QuickAddGrimoire["passages"] = [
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

const OTHER_GRIMOIRE: QuickAddGrimoire = {
  id: "22222222-2222-4222-8222-222222222222",
  name: "Kiln",
  passages: PASSAGES,
  sharing: { kind: "private" },
  today: TODAY,
};
const JOINED_GRIMOIRE: QuickAddGrimoire = {
  id: "33333333-3333-4333-8333-333333333333",
  name: "Kiln",
  passages: PASSAGES,
  sharing: { kind: "joined", owner: "Rowan" },
  today: TODAY,
};

vi.mock(
  import("next/navigation"),
  () => import("../components/router-test-kit.ts"),
);

type QuickAddInputs = ComponentProps<typeof QuickAdd>;
type QuickAddResult = Awaited<ReturnType<QuickAddInputs["saveAction"]>>;

const OFFERED: readonly QuickAddGrimoire[] = [
  OTHER_GRIMOIRE,
  {
    id: FOX_GRIMOIRE.id,
    name: FOX_GRIMOIRE.name,
    sharing: FOX_GRIMOIRE.sharing,
    passages: PASSAGES,
    today: TODAY,
  },
];

function quickAddHeader({
  loadAction = async (): Promise<readonly QuickAddGrimoire[]> => OFFERED,
  saveAction = async (): Promise<QuickAddResult> => ({ kind: "saved" }),
}: Partial<QuickAddInputs>): JSX.Element {
  const add = quickAddFixture({ loadAction, saveAction });
  return (
    pageHeaderFixture({ add })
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
    applyTheme();
  });

  describe("use_case_quick_add", () => {
    test("shows pending and saved feedback and keeps the chosen quest and list", {
      tags: ["feedback-recovery"],
    }, async () => {
      vi.mocked(usePathname).mockReturnValue(`/grimoires/${FOX_GRIMOIRE.id}`);
      const reply = Promise.withResolvers<QuickAddResult>();
      await openQuickAdd({ saveAction: () => reply.promise });

      const dialog = quickAdd.dialog();

      await expect.element(dialog).toBeVisible();
      await expect.element(sitePanel()).not.toBeInTheDocument();

      const quest = quickAdd.quest();

      await expect.element(quest).toHaveValue(FOX_GRIMOIRE.name);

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
        .toHaveAccessibleDescription(PASSAGES_COPY.kinds.plain);

      await userEvent.keyboard("{ArrowDown}");
      await userEvent.keyboard("{Enter}");

      await expect.element(list).toHaveValue("Sketches");
      await expect.element(text).toHaveAccessibleName("Spell");

      await text.fill("Glaze the blue bowl");
      await quickAdd.submitButton().click();

      await expect
        .element(dialog.getByRole(...named("button", QUICK_ADD_COPY.saving)))
        .toBeDisabled();
      await expect.element(text).toHaveFocus();
      await expect.element(dialog.getByRole("status")).not.toBeInTheDocument();
      await expect.element(text).toHaveValue("");

      reply.resolve({ kind: "saved" });

      await expect.element(quickAdd.submitButton()).toBeEnabled();
      await expect
        .element(dialog.getByRole(...named("status", "")))
        .toHaveTextContent(
          QUICK_ADD_COPY.savedToPassage(FOX_GRIMOIRE.name, "Sketches"),
        );
      await expect.element(text).toHaveValue("");
      await expect.element(quest).toHaveValue(FOX_GRIMOIRE.name);
      await expect.element(list).toHaveValue("Sketches");
      await expect.element(text).toHaveFocus();

      await userEvent.keyboard("{Escape}");

      await expect.element(dialog).not.toBeInTheDocument();
      await expect.element(panelButton()).toHaveFocus();
    });

    test("into a Prophecies passage, Add moves to the Date step, whose Back keeps the text and whose Add prophecy sends the day", {
      tags: ["keyboard-focus"],
    }, async () => {
      vi.mocked(usePathname).mockReturnValue(`/grimoires/${FOX_GRIMOIRE.id}`);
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

      await expect
        .element(text)
        .toHaveAccessibleName(QUICK_ADD_COPY.textLabel("date"));

      await text.fill("Grant deadline");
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
          QUICK_ADD_COPY.savedToPassage(FOX_GRIMOIRE.name, "Deadlines"),
        );
      await expect.element(text).toHaveValue("");
      await expect.element(text).toHaveFocus();
      expect(sent).toStrictEqual([
        {
          questId: FOX_GRIMOIRE.id,
          listId: "0f4f3c38-6a55-4d8e-9a43-0f8f7f1f6d21",
          text: "Grant deadline",
          day: "2027-01-15",
        },
      ]);
    });

    test("a refused date keeps its chosen day for retry, and the next date starts on today", {
      tags: ["feedback-recovery"],
    }, async () => {
      vi.mocked(usePathname).mockReturnValue(`/grimoires/${FOX_GRIMOIRE.id}`);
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
      vi.mocked(usePathname).mockReturnValue(`/grimoires/${FOX_GRIMOIRE.id}`);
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
          QUICK_ADD_COPY.savedCheckedOff(FOX_GRIMOIRE.name, "Plans"),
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
          QUICK_ADD_COPY.savedToPassage(FOX_GRIMOIRE.name, "Sketches"),
        );
      expect(sent).toStrictEqual([
        {
          questId: FOX_GRIMOIRE.id,
          listId: "6b778253-0b8a-4c2f-9072-3768bccb3e56",
          text: "Wedge the clay",
          checkedOff: true,
        },
        {
          questId: FOX_GRIMOIRE.id,
          listId: "ddd24b82-23a2-4b82-80c5-886b70093227",
          text: "A blue bowl",
        },
      ]);
    });

    test("opens Quick Add whole once the quests load, with busy feedback and the trail band's animation meanwhile", async () => {
      const offer = Promise.withResolvers<QuickAddGrimoire[]>();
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

      offer.resolve([OTHER_GRIMOIRE]);

      await expect.element(quickAdd.text()).toBeVisible();
      await expect.element(sitePanel()).not.toBeInTheDocument();
      // Quick Add hides the band from assistive technology, so it is held
      // from before it opened.
      await expect
        .poll(() => bandElement.hasAttribute("data-loading"))
        .toBe(false);
    });

    test("closing the drawer while quests load leaves Quick Add closed", async () => {
      const offer = Promise.withResolvers<readonly QuickAddGrimoire[]>();
      const loadAction = vi
        .fn<QuickAddInputs["loadAction"]>()
        .mockReturnValueOnce(offer.promise)
        .mockResolvedValue([OTHER_GRIMOIRE]);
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

      await expect.element(quickAdd.quest()).toHaveValue(OTHER_GRIMOIRE.name);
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

      await expect.element(quickAdd.quest()).toHaveValue(OTHER_GRIMOIRE.name);

      const text = quickAdd.text();
      await text.fill("Fire on Friday");
      await quickAdd.submitButton().click();

      await expect.element(text).toHaveValue("");

      first.resolve({
        kind: "problem",
        text: QUICK_ADD_COPY.passageUnavailable,
      });

      await expect
        .element(dialog.getByRole("alert"))
        .toHaveTextContent(QUICK_ADD_COPY.passageUnavailable);
      await expect.element(text).toHaveValue("Fire on Friday");
      await expect
        .element(
          dialog.getByRole(...named("button", SITE_COPY.closeNotification)),
        )
        .not.toBeInTheDocument();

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

      await expect.element(dialog.getByRole("status")).not.toBeInTheDocument();

      retry.resolve({ kind: "saved" });

      await expect
        .element(dialog.getByRole("status"))
        .toHaveTextContent(
          QUICK_ADD_COPY.savedToPassage(OTHER_GRIMOIRE.name, "Plans"),
        );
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
        loadAction: async () => [OTHER_GRIMOIRE, JOINED_GRIMOIRE],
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
          GRIMOIRE_SHARING_COPY.option("Kiln", JOINED_GRIMOIRE.sharing),
        ]);
      await expect
        .element(
          page.getByRole(
            ...named(
              "option",
              GRIMOIRE_SHARING_COPY.option("Kiln", JOINED_GRIMOIRE.sharing),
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
          dialog.getByRole(...named("link", QUICK_ADD_COPY.noGrimoiresLink)),
        )
        .toHaveAttribute("href", "/library");
      await expect.element(quickAdd.text()).not.toBeInTheDocument();
    });
  });
});
