import { expect, type Locator, type Page } from "@playwright/test";
import { ACCOUNT_COPY } from "@/ui/copy/account.ts";
import { CREDITS_COPY } from "@/ui/copy/credits.ts";
import { GRIMOIRE_COPY } from "@/ui/copy/grimoire.ts";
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
import { quickAdd } from "../support/parts/quick-add/playwright.ts";
import { sitePanel } from "../support/parts/site-panel/playwright.ts";
import { named } from "../support/stable/named.ts";
import type { TestData } from "../support/test-database/data-test-kit.ts";
import type { PageName } from "./options.ts";

const SEED_SUFFIX_LENGTH = 8;

type Marker = (page: Page) => Locator;

interface Seed {
  readonly questId: string;
  readonly quest: string;
  readonly task: string;
  readonly riteId: string;
  readonly rite: string;
}

interface AuditPage {
  readonly path: string;
  readonly marker: Marker;
  readonly signedOut?: true;
  readonly ownContent?: true;
  readonly change: {
    readonly from: string;
    readonly openScope: (page: Page) => Locator | Promise<Locator>;
    readonly link: string;
  };
  readonly dialog?: { readonly open: string; readonly name: string };
}

async function seedPages(testData: TestData): Promise<Seed> {
  const suffix = crypto.randomUUID().slice(0, SEED_SUFFIX_LENGTH);
  const quest = await testData.quest(`Audit garden ${suffix}`);
  const task = `Order seeds ${suffix}`;
  await testData.task(quest, task);
  const rite = await testData.rite(`Audit morning pages ${suffix}`);
  return {
    questId: quest.id,
    quest: quest.name,
    task,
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

function mainLink(name: string): Marker {
  return (page: Page): Locator =>
    page.getByRole("main").getByRole(...named("link", name));
}

function auditPages(seed: Seed): Record<PageName, AuditPage> {
  const home = {
    path: "/",
    marker: (page: Page): Locator =>
      page.getByRole("main").getByRole(...named("checkbox", seed.task)),
    ownContent: true,
    change: {
      from: "/quests",
      openScope: sitePanel.open,
      link: HOME_COPY.headerLink,
    },
  } satisfies AuditPage;
  return {
    login: {
      path: "/login",
      signedOut: true,
      marker: mainText(LOGIN_COPY.intro),
      change: {
        from: "/signup",
        openScope: main,
        link: SIGNUP_COPY.signInLink,
      },
    },
    signup: {
      path: "/signup",
      signedOut: true,
      marker: mainText(SIGNUP_COPY.intro),
      change: { from: "/login", openScope: main, link: LOGIN_COPY.signUpLink },
    },
    credits: {
      path: "/credits",
      signedOut: true,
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
      marker: mainText(seed.task),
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
  target: AuditPage,
  seed: Seed,
): Promise<void> {
  const marker = target.marker(page);
  await expect(
    marker,
    "page content check: expected the audited page's content",
  ).toBeVisible();
  if (name === "rite") {
    await checkRiteName(marker, seed.rite);
  }
  if (target.ownContent !== true && target.signedOut !== true) {
    await checkAccount(page, seed);
  }
}

export type { AuditPage, Seed };
export { auditPages, checkContent, seedPages };
