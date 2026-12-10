// An action's outcome shows before the server replies, in the built site,
// where only the real App Router and server show when each reply lands.
// Each test holds the reply until it has checked the page in between.

import { expect, type Page, type Request } from "@playwright/test";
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
import { holdPageResponse } from "./hold-page-response.ts";

const STARTED_QUEST =
  /\/quests\/[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/u;
const TIMER_PAGE = /\/timer\/50\/10\/\d+/u;

// The trail band's heading, which names the page.
function trailHeading(page: Page): ReturnType<Page["getByRole"]> {
  return page
    .getByRole(...named("region", SITE_COPY.breadcrumbs))
    .getByRole("heading", { level: 1 });
}

interface HeldAction {
  readonly requested: Promise<Request>;
  readonly answer: (reply: "continue" | "abort") => void;
}

// Holds the next Server Action until the test has checked the page in progress.
async function holdServerAction<T>(
  page: Page,
  inspect: (action: HeldAction) => Promise<T>,
): Promise<T> {
  const requested = Promise.withResolvers<Request>();
  const answer = Promise.withResolvers<"continue" | "abort">();
  await page.route("**/*", async (route) => {
    const request = route.request();
    if (
      request.method() !== "POST" ||
      (await request.headerValue("next-action")) === null
    ) {
      await route.fallback();
      return;
    }
    requested.resolve(request);
    if ((await answer.promise) === "abort") {
      await route.abort();
      return;
    }
    await route.continue();
  });
  try {
    return await inspect({
      requested: requested.promise,
      answer: answer.resolve,
    });
  } finally {
    answer.resolve("abort");
    await page.unrouteAll({ behavior: "wait" });
  }
}

// Opens New quest on Quests and fills in the name.
async function fillNewQuest(
  page: Page,
  name: string,
  template: string = NEW_QUEST_COPY.templates.starter.name,
): Promise<ReturnType<Page["getByRole"]>> {
  await click(page.getByRole(...named("link", QUESTS_COPY.headerLink)));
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
  test("the quest's page opens with its name before the server replies, and its Overview follows", {
    tag: "@webkit",
  }, async ({ account, page }) => {
    await logIn(page, account);
    const dialog = await fillNewQuest(page, "Pottery");
    await holdServerAction(page, async ({ requested, answer }) => {
      await click(dialog.getByRole(...named("button", NEW_QUEST_COPY.start)));
      await expect(dialog).toHaveCount(0);
      await expect(trailHeading(page)).toHaveText("Pottery");
      expect(new URL((await requested).url()).pathname).toBe("/quests");
      answer("continue");
    });

    await expect(page).toHaveURL(STARTED_QUEST);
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

  test("a refused start brings Quests back with the dialog as the user left it, saying why", {
    tag: ["@feedback-recovery", "@webkit"],
  }, async ({ account, page, testData }) => {
    const { id } = await testData.quest("Ceramics");
    await logIn(page, account);
    const dialog = await fillNewQuest(
      page,
      "Pottery",
      NEW_QUEST_COPY.templates.blank.name,
    );
    await fill(
      dialog.getByRole(...named("textbox", QUESTS_COPY.motivationLabel)),
      "To make a bowl",
    );
    await page.evaluate((existingId: string): void => {
      Object.defineProperty(crypto, "randomUUID", { value: () => existingId });
    }, id);
    await holdServerAction(page, async ({ requested, answer }) => {
      await click(dialog.getByRole(...named("button", NEW_QUEST_COPY.start)));
      await expect(trailHeading(page)).toHaveText("Pottery");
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
  test("choosing Start shows the timer from the chosen schedule before the server's page arrives", {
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
        await expect(
          page.getByRole(...named("region", TIMER_COPY.displayLabel)),
        ).toBeVisible();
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
