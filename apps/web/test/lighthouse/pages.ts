import { expect, type Locator, type Page } from "@playwright/test";
import type { User } from "@/accounts/users-store.ts";
import { writeListContents } from "@/lists/list-item-store.ts";
import { readLists } from "@/lists/list-store.ts";
import { ACCOUNT_COPY } from "@/ui/copy/account.ts";
import { ACTIVITY_LOG_COPY } from "@/ui/copy/activity-log.ts";
import { CADENCE_COPY } from "@/ui/copy/cadence.ts";
import { CREDITS_COPY } from "@/ui/copy/credits.ts";
import { FIGHTS_COPY } from "@/ui/copy/fights.ts";
import { GRIMOIRE_COPY } from "@/ui/copy/grimoire.ts";
import { HEALTH_COPY } from "@/ui/copy/health.ts";
import { HOME_COPY } from "@/ui/copy/home.ts";
import { LISTS_COPY } from "@/ui/copy/lists.ts";
import { LOGIN_COPY } from "@/ui/copy/login.ts";
import { PROFILE_COPY } from "@/ui/copy/profile.ts";
import { QUEST_OVERVIEW_COPY } from "@/ui/copy/quest-overview.ts";
import { NEW_QUEST_COPY, QUESTS_COPY } from "@/ui/copy/quests.ts";
import { SETTINGS_COPY } from "@/ui/copy/settings.ts";
import { SIGNUP_COPY } from "@/ui/copy/signup.ts";
import { TIMER_COPY } from "@/ui/copy/timer.ts";
import { WORKSPACES_COPY } from "@/ui/copy/workspaces.ts";
import { DAWDLE_IMP } from "../support/fights-test-kit.ts";
import { quickAdd } from "../support/parts/quick-add/playwright.ts";
import { sitePanel } from "../support/parts/site-panel/playwright.ts";
import { containing, named } from "../support/stable/named.ts";
import {
  checkOffAt,
  taskIdentity,
} from "../support/test-database/check-off-test-kit.ts";
import { testDatabaseTime } from "../support/test-database/clock-test-kit.ts";
import type { TestData } from "../support/test-database/data-test-kit.ts";
import { seedFight } from "../support/test-database/fight-test-kit.ts";
import { type PageName, SIGNED_OUT_PAGE } from "./options.ts";

const SEED_SUFFIX_LENGTH = 8;
// How long before the check-off the fight began, so the check-off hits it.
const FIGHT_LEAD_MS = 60_000;

type Marker = (page: Page) => Locator;

interface Seed {
  readonly questId: string;
  readonly quest: string;
  readonly task: string;
  // A task checked off during the fight, which the Activity Log shows.
  readonly checkedOff: string;
  readonly riteId: string;
  readonly rite: string;
}

interface LighthousePage {
  readonly path: string;
  readonly marker: Marker;
  readonly ownContent?: true;
  readonly change: {
    readonly from: string;
    readonly openScope: (page: Page) => Locator | Promise<Locator>;
    readonly link: string;
  };
  readonly dialog?: { readonly open: string; readonly name: string };
}

// A signed-in user's data for every page: a quest with a recurring task,
// a rite, and a fight in progress that a checked-off task has hit.
async function seedPages(
  testData: TestData & { readonly account: User },
): Promise<Seed> {
  const { account } = testData;
  const suffix = crypto.randomUUID().slice(0, SEED_SUFFIX_LENGTH);
  const quest = await testData.quest(`Lighthouse garden ${suffix}`);
  const task = `Order seeds ${suffix}`;
  const recurring = await testData.task(quest, task);
  const [tasks] = await readLists(account.id, quest.id);
  if (tasks === undefined) {
    throw new Error("The quest has no Tasks list");
  }
  await writeListContents(account.id, quest.id, tasks.id, {
    kind: "recurring",
    id: recurring.id,
    cadence: "daily",
  });
  const watered = await testData.task(quest, `Water seedlings ${suffix}`);
  const rite = await testData.rite(`Lighthouse morning pages ${suffix}`);
  const now = await testDatabaseTime();
  await seedFight(
    account,
    DAWDLE_IMP.id,
    new Date(now.getTime() - FIGHT_LEAD_MS),
  );
  await checkOffAt(account, quest, taskIdentity(watered), {
    at: now,
    timeZone: account.timeZone,
  });
  return {
    questId: quest.id,
    quest: quest.name,
    task,
    checkedOff: watered.text,
    riteId: rite.id,
    rite: rite.name,
  };
}

function main(page: Page): Locator {
  return page.getByRole("main");
}

function mainText(text: string): Marker {
  return (page: Page): Locator =>
    page.getByRole("main").getByText(text, { exact: true });
}

// A list item's text in the main content, not the quest panel's next task.
function mainItem(text: string): Marker {
  return (page: Page): Locator =>
    page
      .getByRole("main")
      .getByRole("listitem")
      .getByText(text, { exact: true });
}

function mainLink(name: string): Marker {
  return (page: Page): Locator =>
    page.getByRole("main").getByRole(...named("link", name));
}

function lighthousePages(seed: Seed): Record<PageName, LighthousePage> {
  const home = {
    path: "/",
    marker: (page: Page): Locator =>
      page
        .getByRole(...named("table", CADENCE_COPY.words("daily").heading))
        .getByText(seed.task, { exact: true }),
    ownContent: true,
    change: {
      from: "/quests",
      openScope: sitePanel.open,
      link: HOME_COPY.headerLink,
    },
  } satisfies LighthousePage;
  return {
    login: {
      path: "/login",
      marker: mainText(LOGIN_COPY.intro),
      change: {
        from: "/signup",
        openScope: main,
        link: SIGNUP_COPY.signInLink,
      },
    },
    signup: {
      path: "/signup",
      marker: mainText(SIGNUP_COPY.intro),
      change: { from: "/login", openScope: main, link: LOGIN_COPY.signUpLink },
    },
    credits: {
      path: "/credits",
      marker: (page: Page): Locator =>
        page
          .getByRole("main")
          .getByRole(...named("heading", CREDITS_COPY.heading)),
      change: {
        from: "/login",
        openScope: sitePanel.open,
        link: CREDITS_COPY.panelLink,
      },
    },
    home,
    quests: {
      path: "/quests",
      marker: mainLink(seed.quest),
      ownContent: true,
      change: {
        from: "/",
        openScope: sitePanel.open,
        link: QUESTS_COPY.headerLink,
      },
      dialog: { open: NEW_QUEST_COPY.open, name: NEW_QUEST_COPY.title },
    },
    overview: {
      path: `/quests/${seed.questId}`,
      marker: mainItem(seed.task),
      ownContent: true,
      change: { from: "/quests", openScope: main, link: seed.quest },
      dialog: {
        open: QUEST_OVERVIEW_COPY.performRiteOn(LISTS_COPY.types.task),
        name: QUEST_OVERVIEW_COPY.performRite,
      },
    },
    grimoire: {
      path: "/grimoire",
      marker: mainLink(seed.rite),
      ownContent: true,
      change: {
        from: "/",
        openScope: sitePanel.open,
        link: GRIMOIRE_COPY.heading,
      },
    },
    rite: {
      path: `/grimoire/${seed.riteId}`,
      marker: (page: Page): Locator =>
        page
          .getByRole("main")
          .getByRole(...named("textbox", GRIMOIRE_COPY.name)),
      ownContent: true,
      change: { from: "/grimoire", openScope: main, link: seed.rite },
    },
    "activity-log": {
      path: "/activity-log",
      marker: (page: Page): Locator =>
        page
          .getByRole("main")
          .getByRole(
            ...named(
              "cell",
              containing(`${ACTIVITY_LOG_COPY.checkedOff}${seed.checkedOff}`),
            ),
          ),
      ownContent: true,
      change: {
        from: "/",
        openScope: sitePanel.open,
        link: HEALTH_COPY.logLink,
      },
    },
    badlands: {
      path: "/badlands",
      marker: mainLink(FIGHTS_COPY.fightOnHome),
      change: {
        from: "/",
        openScope: sitePanel.open,
        link: FIGHTS_COPY.badlands,
      },
    },
    timer: {
      path: "/timer",
      marker: (page: Page): Locator =>
        page.getByRole(...named("combobox", TIMER_COPY.workLabel)),
      change: {
        from: "/",
        openScope: sitePanel.open,
        link: TIMER_COPY.panelLink,
      },
    },
    profile: {
      path: "/profile",
      marker: (page: Page): Locator =>
        page
          .getByRole("main")
          .getByRole(...named("textbox", ACCOUNT_COPY.nameLabel)),
      change: {
        from: "/",
        openScope: sitePanel.open,
        link: PROFILE_COPY.headerLink,
      },
    },
    settings: {
      path: "/settings",
      marker: (page: Page): Locator =>
        page.getByRole(...named("heading", WORKSPACES_COPY.appearance)),
      change: {
        from: "/",
        openScope: sitePanel.open,
        link: SETTINGS_COPY.headerLink,
      },
    },
  };
}

// Pages with shared content expose the account's quest list via Quick Add.
async function checkAccount(page: Page, seed: Seed): Promise<void> {
  const dialog = await quickAdd.open(page);
  try {
    await expect(
      quickAdd.quest(dialog),
      "account check: Quick Add must show the signed-in account's seeded quest",
    ).toHaveValue(seed.questId);
  } finally {
    await quickAdd.close(dialog);
  }
}

async function checkRiteName(marker: Locator, name: string): Promise<void> {
  await expect(
    marker,
    "account check: expected the signed-in account's seeded rite",
  ).toHaveValue(name);
}

async function checkContent(
  page: Page,
  name: PageName,
  target: LighthousePage,
  seed: Seed,
): Promise<void> {
  const marker = target.marker(page);
  await expect(
    marker,
    "page content check: expected the measured page's content",
  ).toBeVisible();
  if (name === "rite") {
    await checkRiteName(marker, seed.rite);
  }
  if (target.ownContent !== true && !SIGNED_OUT_PAGE.safeParse(name).success) {
    await checkAccount(page, seed);
  }
}

export type { LighthousePage, Seed };
export { checkContent, lighthousePages, seedPages };
