// Quick Add with controlled replies at its I/O boundary. The built-site
// Quick Add flow checks persistence through the real Server Action.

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
import { QUEST_SHARING_COPY } from "@/ui/copy/quest-members.ts";
import { QUICK_ADD_COPY } from "@/ui/copy/quick-add.ts";
import { SITE_COPY } from "@/ui/copy/site.ts";
import { tabForward } from "../../support/keyboard-test-kit.ts";
import { FOX_QUEST } from "../app/(workspace)/page-fixtures.ts";
import {
  openPanel,
  panelButton,
  sitePanel,
} from "../components/site-panel-test-kit.ts";
import { applyTheme } from "../themes/theme-test-kit.ts";
import {
  LAPTOP_VIEWPORT,
  PHONE_VIEWPORT,
  setViewport,
} from "../viewports-test-kit.ts";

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

const route = vi.hoisted(() => ({ pathname: "/" }));
vi.mock("next/navigation", () => ({
  usePathname: (): string => route.pathname,
  useRouter: (): { refresh: () => void } => ({ refresh: vi.fn() }),
  useSearchParams: (): URLSearchParams => new URLSearchParams(),
}));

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
  const quickAdd = <QuickAdd loadAction={loadAction} saveAction={saveAction} />;
  return (
    <PageHeader
      panel={<SitePanel links={<AccountLinks quickAdd={quickAdd} />} />}
    />
  );
}

async function openQuickAdd(
  inputs: Partial<QuickAddInputs> = {},
): Promise<void> {
  await render(quickAddHeader(inputs));
  await panelButton().click();
  await page
    .getByRole("button", { name: QUICK_ADD_COPY.panelItem, exact: true })
    .click();
}

beforeEach(() => {
  applyTheme("parchment");
  route.pathname = "/";
});

describe("use_case_quick_add", () => {
  test("Quick Add shows pending and saved feedback and keeps the chosen quest and list", {
    tags: ["feedback-recovery"],
  }, async () => {
    route.pathname = `/quests/${FOX_QUEST.id}`;
    const reply = Promise.withResolvers<QuickAddResult>();
    await openQuickAdd({ saveAction: () => reply.promise });

    const dialog = page.getByRole("dialog", { name: QUICK_ADD_COPY.heading });
    await expect.element(dialog).toBeVisible();
    await expect.element(sitePanel()).not.toBeInTheDocument();
    const quest = dialog.getByRole("combobox", {
      name: QUICK_ADD_COPY.questLabel,
    });
    await expect.element(quest).toHaveValue(FOX_QUEST.id);

    const text = dialog.getByRole("textbox", {
      name: QUICK_ADD_COPY.textLabel,
    });
    await dialog.getByRole("button", { name: QUICK_ADD_COPY.save }).click();
    await expect
      .element(text)
      .toHaveAccessibleDescription(
        expect.stringContaining(QUICK_ADD_COPY.problem("empty")),
      );
    await expect.element(text).toHaveFocus();

    const list = dialog.getByRole("combobox", {
      name: QUICK_ADD_COPY.listLabel,
    });
    await list.selectOptions("Sketches");
    await text.fill("Glaze the blue bowl");
    await dialog.getByRole("button", { name: QUICK_ADD_COPY.save }).click();
    await expect
      .element(dialog.getByRole("button", { name: QUICK_ADD_COPY.saving }))
      .toBeDisabled();
    await expect.element(text).toHaveFocus();
    await expect
      .element(dialog.getByRole("status"))
      .toHaveTextContent(
        QUICK_ADD_COPY.savedToList(FOX_QUEST.name, "Sketches"),
      );
    await expect.element(text).toHaveValue("");

    reply.resolve({ kind: "saved" });
    await expect
      .element(dialog.getByRole("button", { name: QUICK_ADD_COPY.save }))
      .toBeEnabled();
    await expect
      .element(dialog.getByRole("status"))
      .toHaveTextContent(
        QUICK_ADD_COPY.savedToList(FOX_QUEST.name, "Sketches"),
      );
    await expect.element(text).toHaveValue("");
    await expect.element(quest).toHaveValue(FOX_QUEST.id);
    await expect
      .element(list)
      .toHaveValue("ddd24b82-23a2-4b82-80c5-886b70093227");
    await expect.element(text).toHaveFocus();

    await userEvent.keyboard("{Escape}");
    await expect.element(dialog).not.toBeInTheDocument();
    await expect.element(panelButton()).toHaveFocus();
  });

  test("into a Dates list, Add moves to the Date step, whose Back keeps the text and whose Add date sends the day", {
    tags: ["product-outcome", "keyboard-focus"],
  }, async () => {
    route.pathname = `/quests/${FOX_QUEST.id}`;
    const sent: QuickAddRequest[] = [];
    await openQuickAdd({
      saveAction: (request: QuickAddRequest): Promise<QuickAddResult> => {
        sent.push(request);
        return Promise.resolve({ kind: "saved" });
      },
    });
    const dialog = page.getByRole("dialog", { name: QUICK_ADD_COPY.heading });
    const text = dialog.getByRole("textbox", {
      name: QUICK_ADD_COPY.textLabel,
    });
    await dialog
      .getByRole("combobox", { name: QUICK_ADD_COPY.listLabel })
      .selectOptions("Deadlines");
    await text.fill("Grant deadline");
    // The status region stays mounted through the Date step, so it
    // announces the save when Add date returns to the text.
    const region = dialog.getByRole("status").element();
    await dialog.getByRole("button", { name: QUICK_ADD_COPY.save }).click();

    // The Date step, in the same dialog, starts on the quest's today.
    const step = dialog.getByRole("group", { name: DATES_COPY.quickAdd.step });
    await expect.element(step).toBeVisible();
    await expect.element(text).not.toBeInTheDocument();
    await expect.element(dialog.getByText("Grant deadline")).toBeVisible();
    await expect
      .element(step.getByRole("button", { name: dayWords(TODAY, TODAY).name }))
      .toHaveFocus();
    expect(sent).toEqual([]);

    // Back keeps the text, which takes focus.
    await dialog
      .getByRole("button", { name: DATES_COPY.quickAdd.back })
      .click();
    await expect.element(text).toHaveValue("Grant deadline");
    await expect.element(text).toHaveFocus();

    await dialog.getByRole("button", { name: QUICK_ADD_COPY.save }).click();
    const next = step.getByRole("button", {
      name: DATES_COPY.dialog.nextMonth,
    });
    await next.click();
    await next.click();
    await step
      .getByRole("button", { name: dayWords("2027-01-15", TODAY).name })
      .click();
    await dialog.getByRole("button", { name: DATES_COPY.dialog.add }).click();

    await expect
      .element(dialog.getByRole("status"))
      .toHaveTextContent(
        QUICK_ADD_COPY.savedToList(FOX_QUEST.name, "Deadlines"),
      );
    expect(dialog.getByRole("status").element()).toBe(region);
    await expect.element(text).toHaveValue("");
    await expect.element(text).toHaveFocus();
    expect(sent).toEqual([
      {
        questId: FOX_QUEST.id,
        listId: "0f4f3c38-6a55-4d8e-9a43-0f8f7f1f6d21",
        text: "Grant deadline",
        day: "2027-01-15",
      },
    ]);
  });

  test("Quick Add opens whole once the quests load, with the item busy and the trail band's animation running meanwhile", {
    tags: ["product-outcome"],
  }, async () => {
    const offer = Promise.withResolvers<QuickAddQuest[]>();
    await openQuickAdd({ loadAction: () => offer.promise });

    const item = sitePanel().getByRole("button", {
      name: QUICK_ADD_COPY.panelItem,
      exact: true,
    });
    await expect.element(item).toHaveAttribute("aria-busy", "true");
    // The band animates, but doesn't say a page is loading.
    const band = page.getByRole("region", { name: SITE_COPY.breadcrumbs });
    await expect.element(band).toHaveAttribute("data-loading");
    await expect.element(band).not.toHaveAttribute("aria-busy");
    const bandElement = band.element();
    const dialog = page.getByRole("dialog", { name: QUICK_ADD_COPY.heading });
    await expect.element(dialog).not.toBeInTheDocument();

    offer.resolve([OTHER_QUEST]);
    await expect
      .element(dialog.getByRole("textbox", { name: QUICK_ADD_COPY.textLabel }))
      .toBeVisible();
    await expect.element(sitePanel()).not.toBeInTheDocument();
    // Quick Add hides the band from assistive technology, so it is held
    // from before it opened.
    await expect
      .poll(() => bandElement.hasAttribute("data-loading"))
      .toBe(false);
  });

  test("in the site panel docked beside the page, Quick Add leaves the panel open and returns focus to itself", {
    tags: ["keyboard-focus"],
  }, async () => {
    await setViewport(LAPTOP_VIEWPORT);
    try {
      await render(quickAddHeader({}));
      await openPanel();
      const panel = sitePanel().element();
      const item = sitePanel().getByRole("button", {
        name: QUICK_ADD_COPY.panelItem,
        exact: true,
      });
      await item.click();

      const dialog = page.getByRole("dialog", {
        name: QUICK_ADD_COPY.heading,
      });
      await expect.element(dialog).toBeVisible();
      await dialog
        .getByRole("textbox", { name: QUICK_ADD_COPY.textLabel })
        .click();
      // Quick Add hides the page from assistive technology, so the panel is
      // held from before it opened.
      expect(
        panel.hasAttribute("open"),
        "a click in Quick Add leaves the panel open",
      ).toBe(true);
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

    const dialog = page.getByRole("dialog", { name: QUICK_ADD_COPY.heading });
    await expect
      .element(
        dialog.getByRole("combobox", { name: QUICK_ADD_COPY.questLabel }),
      )
      .toHaveValue(OTHER_QUEST.id);
    const text = dialog.getByRole("textbox", {
      name: QUICK_ADD_COPY.textLabel,
    });
    await text.fill("Fire on Friday");
    await dialog.getByRole("button", { name: QUICK_ADD_COPY.save }).click();
    await expect.element(text).toHaveValue("");

    first.resolve({ kind: "problem", text: QUICK_ADD_COPY.listUnavailable });

    await expect
      .element(dialog.getByRole("alert"))
      .toHaveTextContent(QUICK_ADD_COPY.listUnavailable);
    await expect.element(text).toHaveValue("Fire on Friday");
    await expect.element(dialog.getByRole("status")).toHaveTextContent("");
    const save = dialog.getByRole("button", {
      name: QUICK_ADD_COPY.save,
      exact: true,
    });
    await expect.element(text).toHaveFocus();
    await tabForward();
    await expect.element(save).toHaveFocus();
    await userEvent.keyboard("{Enter}");
    await expect
      .element(dialog.getByRole("status"))
      .toHaveTextContent(QUICK_ADD_COPY.savedToList(OTHER_QUEST.name, "Plans"));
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
    const dialog = page.getByRole("dialog", { name: QUICK_ADD_COPY.heading });
    const text = dialog.getByRole("textbox", {
      name: QUICK_ADD_COPY.textLabel,
    });
    await text.fill("Fire on Friday");
    await dialog.getByRole("button", { name: QUICK_ADD_COPY.save }).click();
    await expect.element(text).toHaveValue("");
    await text.fill("Glaze on Saturday");
    const list = dialog.getByRole("combobox", {
      name: QUICK_ADD_COPY.listLabel,
    });
    await list.click();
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
    await openQuickAdd({ loadAction: async () => [OTHER_QUEST, JOINED_QUEST] });

    const quest = page
      .getByRole("dialog", { name: QUICK_ADD_COPY.heading })
      .getByRole("combobox", { name: QUICK_ADD_COPY.questLabel });
    await expect.element(quest).toBeVisible();
    const options = [...quest.element().querySelectorAll("option")].map(
      (option) => option.textContent,
    );
    expect(options).toEqual([
      "Kiln",
      QUEST_SHARING_COPY.option("Kiln", JOINED_QUEST.sharing),
    ]);
    expect(options[1]).toContain("Rowan");
  });

  test("with no Active quest the dialog points to Quests", {
    tags: ["discoverability"],
  }, async () => {
    await openQuickAdd({ loadAction: async () => [] });

    const dialog = page.getByRole("dialog", { name: QUICK_ADD_COPY.heading });
    await expect
      .element(dialog.getByRole("link", { name: QUICK_ADD_COPY.noQuestsLink }))
      .toHaveAttribute("href", "/quests");
    await expect
      .element(dialog.getByRole("textbox", { name: QUICK_ADD_COPY.textLabel }))
      .not.toBeInTheDocument();
  });
});
