// A Server Action or navigation can finish while the user is still on the
// current page. Hold the response to check what they see while they wait.

import { expect, type Page } from "@playwright/test";
import { STARTING_TASKS_NAME } from "@/lists/list.ts";
import { QUEST_OVERVIEW_COPY } from "@/ui/copy/quest-overview.ts";
import { NEW_QUEST_COPY, QUESTS_COPY } from "@/ui/copy/quests.ts";
import { SITE_COPY } from "@/ui/copy/site.ts";
import { TIMER_COPY } from "@/ui/copy/timer.ts";
import { test } from "../support/playwright/fixtures.ts";
import { logIn } from "../support/playwright/log-in.ts";
import { named } from "../support/stable/named.ts";
import {
  check,
  click,
  fill,
  press,
  revisit,
  whenHydrated,
} from "../support/stable/playwright.ts";
import { holdPageResponse, holdServerAction } from "./hold-page-response.ts";

const STARTED_QUEST =
  /\/quests\/[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/u;
const TIMER_PAGE = /\/timer\/50\/10\/\d+/u;

// The trail band's heading, which names the page.
function trailHeading(page: Page): ReturnType<Page["getByRole"]> {
  return page
    .getByRole(...named("region", SITE_COPY.breadcrumbs))
    .getByRole("heading", { level: 1 });
}

// Opens New quest on Quests and fills in the name.
async function fillNewQuest(
  page: Page,
  name: string,
  template: string = NEW_QUEST_COPY.templates.starter.name,
): Promise<ReturnType<Page["getByRole"]>> {
  const open = page.getByRole(...named("button", NEW_QUEST_COPY.open));
  await click(open);
  const choose = page.getByRole(...named("dialog", NEW_QUEST_COPY.title));
  await check(choose.getByRole(...named("radio", template)));
  await click(choose.getByRole(...named("button", NEW_QUEST_COPY.next)));
  const details = page.getByRole(
    ...named("dialog", NEW_QUEST_COPY.detailsTitle(template)),
  );
  await fill(
    details.getByRole(...named("textbox", NEW_QUEST_COPY.nameLabel)),
    name,
  );
  return details;
}

test.describe("use_case_new_quest", () => {
  test("the Quests page stays visible until the new quest is ready", {
    tag: "@webkit",
  }, async ({ account, page }) => {
    await logIn(page, account);
    await click(page.getByRole(...named("link", QUESTS_COPY.headerLink)));
    const dialog = await fillNewQuest(page, "Pottery");
    await holdServerAction(page, async ({ requested, answer }) => {
      await click(dialog.getByRole(...named("button", NEW_QUEST_COPY.start)), {
        state: "pending",
      });
      await expect(dialog).toHaveCount(0);
      await expect(trailHeading(page)).toHaveText(QUESTS_COPY.headerLink);
      expect(new URL((await requested).url()).pathname).toBe("/quests");
      answer("continue");
    });

    await expect(page).toHaveURL(STARTED_QUEST);
    await expect(trailHeading(page)).toHaveText("Pottery");
    await expect(
      page.getByRole(
        ...named(
          "button",
          QUEST_OVERVIEW_COPY.addTo("task", STARTING_TASKS_NAME),
        ),
      ),
    ).toBeVisible();
    await revisit(page, "back");
    await expect(page).toHaveURL("/quests");
    await expect(trailHeading(page)).toHaveText(QUESTS_COPY.headerLink);
  });

  test("a refused start reopens the dialog with the draft and explains why", {
    tag: ["@feedback-recovery", "@webkit"],
  }, async ({ account, page }) => {
    await logIn(page, account);
    await page.evaluate((): void => {
      const submission = crypto.randomUUID();
      Object.defineProperty(crypto, "randomUUID", { value: () => submission });
    });
    await click(page.getByRole(...named("link", QUESTS_COPY.headerLink)));
    const first = await fillNewQuest(page, "Ceramics");
    await click(first.getByRole(...named("button", NEW_QUEST_COPY.start)));
    await expect(trailHeading(page)).toHaveText("Ceramics");
    await revisit(page, "back");
    await expect(page).toHaveURL("/quests");
    const dialog = await fillNewQuest(
      page,
      "Pottery",
      NEW_QUEST_COPY.templates.blank.name,
    );
    await fill(
      dialog.getByRole(...named("textbox", QUESTS_COPY.motivationLabel)),
      "To make a bowl",
    );
    await holdServerAction(page, async ({ requested, answer }) => {
      await click(dialog.getByRole(...named("button", NEW_QUEST_COPY.start)), {
        state: "pending",
      });
      await expect(trailHeading(page)).toHaveText(QUESTS_COPY.headerLink);
      await requested;
      answer("continue");
    });

    await expect(page).toHaveURL("/quests");
    await expect(dialog.getByRole("alert")).toHaveText(NEW_QUEST_COPY.failed);
    await expect(
      dialog.getByRole(...named("textbox", NEW_QUEST_COPY.nameLabel)),
    ).toHaveValue("Pottery");
    await expect(
      dialog.getByRole(...named("textbox", QUESTS_COPY.motivationLabel)),
    ).toHaveValue("To make a bowl");
    await expect(
      dialog.getByRole(...named("button", NEW_QUEST_COPY.close)),
    ).toBeFocused();
    await press(page, "Escape");
    await expect(
      page.getByRole(...named("button", NEW_QUEST_COPY.open)),
    ).toBeFocused();
    await expect(trailHeading(page)).toHaveText(QUESTS_COPY.headerLink);
    await revisit(page, "back");
    await expect(page).toHaveURL("/");
  });
});

test.describe("use_case_timer_start", () => {
  test("the Timer setup stays visible until the running timer is ready", {
    tag: "@webkit",
  }, async ({ account, page }) => {
    await logIn(page, account);
    await click(page.getByRole(...named("link", TIMER_COPY.panelLink)));
    const start = page.getByRole(...named("button", TIMER_COPY.start));
    await whenHydrated(start);

    await holdPageResponse(
      page,
      TIMER_PAGE,
      async ({ start: startNavigation, release }) => {
        await startNavigation(() => click(start, { state: "pending" }));
        await expect(start).toBeVisible();
        await expect(
          page.getByRole(...named("region", TIMER_COPY.displayLabel)),
        ).toBeHidden();
        release();
      },
    );

    // The link's URL comes with the server's page.
    await expect(page).toHaveURL(TIMER_PAGE);
    await expect(
      page.getByRole(...named("region", TIMER_COPY.displayLabel)),
    ).toBeVisible();
  });
});
