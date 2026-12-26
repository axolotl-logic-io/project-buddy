import { expect } from "@playwright/test";
import { eq } from "drizzle-orm";
import { test } from "#tests/runners/playwright/shared/fixtures.ts";
import { logIn } from "#tests/runners/playwright/shared/log-in-test-kit.ts";
import { click } from "#tests/runners/playwright/shared/stable/playwright.ts";
import { t } from "#tests/shared/site-text.ts";
import { named } from "#tests/shared/stable/named.ts";
import { fightRecords } from "@/server/shared/db/tables/fights.ts";
import { users } from "@/server/shared/db/tables/users.ts";

const FIGHT = t("home.widgets.fight.name");
const LONG_AGO = new Date("2026-01-05T12:00:00Z");

test.describe("a widget's dialog on Home", () => {
  test("closes when its link leads to Recurring tasks on the same page", async ({
    account,
    database,
    page,
  }) => {
    await database
      .update(users)
      .set({ healthSince: LONG_AGO })
      .where(eq(users.id, account.id));
    await database
      .insert(fightRecords)
      .values({ userId: account.id, monster: "gnome", startedAt: LONG_AGO });
    await logIn(page, account);
    await click(
      page
        .getByRole(...named("region", t("home.all")))
        .getByRole(...named("button", FIGHT)),
    );
    const dialog = page.getByRole(...named("dialog", FIGHT));
    await click(dialog.getByRole(...named("link", t("fights.healAction"))));

    await expect(dialog).toBeHidden();
    await expect(
      page.getByRole(...named("heading", t("home.widgets.recurring.name"))),
    ).toBeInViewport();
  });
});
