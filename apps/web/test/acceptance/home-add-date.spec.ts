// "use_case_home_add_date" in use-cases/home.md through the built site:
// Coming Up's Add dialog adds a date to a chosen Dates list, asking for its
// day, and Undo takes it back.
import { expect, type Locator, type Page } from "@playwright/test";
import type { User } from "@/accounts/users-store.ts";
import { dayWords } from "@/components/date-words.ts";
import type { QuestId } from "@/ids.ts";
import { readQuestToday } from "@/lists/date-store.ts";
import type { ListId } from "@/lists/list.ts";
import { writeListContents } from "@/lists/list-item-store.ts";
import { listPath } from "@/lists/list-path.ts";
import { readLists, saveList } from "@/lists/list-store.ts";
import { ensureLife } from "@/quests/store.ts";
import { addDays, type LocalDate } from "@/streaks/streaks.ts";
import { DATES_COPY } from "@/ui/copy/dates.ts";
import { HOME_COPY } from "@/ui/copy/home.ts";
import { LISTS_COPY } from "@/ui/copy/lists.ts";
import { test as base } from "../support/playwright/fixtures.ts";
import { logIn } from "../support/playwright/log-in.ts";
import { addMember } from "../support/quests/quest-members-test-kit.ts";
import { named } from "../support/stable/named.ts";
import {
  click,
  fill,
  open,
  press,
  select,
} from "../support/stable/playwright.ts";
import { requireTestCondition } from "../support/test-condition.ts";
import {
  testData as dataFor,
  type TestData,
} from "../support/test-database/data-test-kit.ts";
import { ownLife } from "./life-test-kit.ts";

const BIRTHDAY = "Mum's birthday";
const DEFENCE = "Thesis defence";

interface Destination {
  readonly questId: QuestId;
  readonly id: ListId;
}

interface Background {
  readonly lifeLabel: string;
  readonly deadlinesLabel: string;
  readonly life: Destination;
  readonly deadlines: Destination;
  readonly today: LocalDate;
}

const test = base.extend<{ background: Background }>({
  background: async (
    {
      account,
      testData,
    }: { readonly account: User; readonly testData: TestData },
    use: (background: Background) => Promise<void>,
  ): Promise<void> => {
    await ensureLife(account.id);
    const life = await ownLife(account.id);
    const dates = (await readLists(account.id, life.id)).find(
      ({ type }) => type === "date",
    );
    const today = await readQuestToday(account.id, life.id);
    requireTestCondition(
      dates !== undefined && today !== undefined,
      "Life has no Dates list",
    );
    const thesis = await testData.quest("Thesis");
    const deadlines = await saveList(account.id, thesis.id, {
      name: "Deadlines",
      type: "date",
    });
    requireTestCondition(
      typeof deadlines === "object" && "id" in deadlines,
      "Thesis has no Deadlines list",
    );
    await use({
      lifeLabel: HOME_COPY.listName(life.name, dates.name),
      deadlinesLabel: HOME_COPY.listName(thesis.name, deadlines.name),
      life: { questId: life.id, id: dates.id },
      deadlines: { questId: thesis.id, id: deadlines.id },
      today,
    });
  },
});

function comingUp(page: Page): Locator {
  return page.getByRole(...named("region", DATES_COPY.home.heading));
}

function entry(page: Page): Locator {
  return page.getByRole(...named("dialog", DATES_COPY.home.addDate));
}

function field(page: Page): Locator {
  return entry(page).getByRole(...named("textbox", DATES_COPY.home.field));
}

function menu(page: Page): Locator {
  return entry(page).getByRole(...named("combobox", HOME_COPY.listField));
}

function dialog(page: Page, list: string): Locator {
  return page.getByRole(...named("dialog", DATES_COPY.dialog.addTitle(list)));
}

function dateRow(page: Page, text: string): Locator {
  return page
    .getByRole(...named("list", DATES_COPY.home.heading))
    .getByRole("listitem")
    .filter({ hasText: text });
}

// Opens the dialog and types text into its field.
async function startAdding(page: Page, text: string): Promise<void> {
  await click(
    comingUp(page).getByRole(...named("button", DATES_COPY.home.addDate)),
  );
  await expect(field(page)).toBeFocused();
  await fill(field(page), text);
}

test.describe("use_case_home_add_date", () => {
  test("adds a date to Life's Dates list on the day chosen", {
    tag: "@keyboard-focus",
  }, async ({ account, background, page }) => {
    await logIn(page, account);
    await startAdding(page, BIRTHDAY);

    await expect(menu(page)).toHaveValue(background.lifeLabel);
    await click(menu(page));
    await expect(page.getByRole("option")).toHaveText([
      "Life › Dates",
      "Thesis › Deadlines",
    ]);
    await press(menu(page), "Escape");
    await expect(menu(page)).toHaveAttribute("aria-expanded", "false");

    await press(field(page), "Enter");
    const adding = dialog(page, "Life › Dates");
    const today = dayWords(background.today, background.today);
    await expect(
      adding.getByRole(...named("button", today.name)),
    ).toBeFocused();
    await press(page, "ArrowRight");
    await press(page, "Enter");
    await click(adding.getByRole(...named("button", DATES_COPY.dialog.add)));

    const tomorrow = addDays(background.today, 1);
    const row = dateRow(page, BIRTHDAY);
    await expect(row).toContainText(
      DATES_COPY.countdown({ kind: "days", days: 1 }),
    );
    await expect(row.getByRole(...named("link", "Life"))).toBeVisible();
    await expect(comingUp(page).getByRole("status")).toHaveText(
      DATES_COPY.home.added(
        BIRTHDAY,
        "Life › Dates",
        dayWords(tomorrow, background.today).inStatus,
      ),
    );
    await expect(entry(page)).toBeHidden();
    await expect(
      comingUp(page).getByRole(...named("button", DATES_COPY.home.addDate)),
    ).toBeFocused();

    await open(
      page,
      listPath({
        questId: background.life.questId,
        listId: background.life.id,
      }),
    );
    await expect(page.getByText(BIRTHDAY, { exact: true })).toBeVisible();
  });

  test("starts on the list of the newest date the user added", {
    tag: "@discoverability",
  }, async ({ account, background, page }) => {
    await writeListContents(
      account.id,
      background.deadlines.questId,
      background.deadlines.id,
      { kind: "add", text: "Abstract due", day: background.today },
    );
    await logIn(page, account);
    await startAdding(page, DEFENCE);

    await expect(menu(page)).toHaveValue(background.deadlinesLabel);
  });

  test("choosing Undo takes the added date back", {
    tag: "@feedback-recovery",
  }, async ({ account, background, page }) => {
    await logIn(page, account);
    await startAdding(page, DEFENCE);
    await select(menu(page), { label: "Thesis › Deadlines" });
    await click(entry(page).getByRole(...named("button", HOME_COPY.add)));
    await click(
      dialog(page, "Thesis › Deadlines").getByRole(
        ...named("button", DATES_COPY.dialog.add),
      ),
    );
    const row = dateRow(page, DEFENCE);
    await expect(row.getByRole(...named("link", "Thesis"))).toBeVisible();

    await click(comingUp(page).getByRole(...named("button", LISTS_COPY.undo)));

    await expect(row).not.toBeAttached();
    await open(
      page,
      `/quests/${background.deadlines.questId}?section=${background.deadlines.id}`,
    );
    await expect(
      page.getByRole(...named("heading", "Deadlines", { level: 1 })),
    ).toBeVisible();
    await expect(page.getByText(DEFENCE, { exact: true })).not.toBeAttached();
  });

  test("a shared quest's Dates lists are offered", {
    tag: "@discoverability",
  }, async ({ account, background, otherAccount, page }) => {
    const band = await dataFor(otherAccount).quest("Band");
    await saveList(otherAccount.id, band.id, { name: "Gigs", type: "date" });
    await addMember(otherAccount, band.id, account);
    await logIn(page, account);
    await startAdding(page, "Open mic");

    await expect(menu(page)).toHaveValue(background.lifeLabel);
    await click(menu(page));
    await expect(
      page.getByRole(...named("option", "Band › Gigs")),
    ).toBeAttached();
  });
});
