// Acceptance scenarios from issues #1314 and #1327 through the built
// site and the run's fake Zotero: burying and unburying references,
// preserving their places, and updating the list's count.

import { expect, type Locator, type Page } from "@playwright/test";
import type { User } from "@/accounts/users-store.ts";
import { QUEST_OVERVIEW_COPY } from "@/ui/copy/quest-overview.ts";
import { ZOTERO_COPY } from "@/ui/copy/zotero.ts";
import { plainText } from "@/zotero/works-cited.ts";
import type { ZoteroReferenceId } from "@/zotero/zotero.ts";
import {
  buryZoteroReference,
  moveZoteroReference,
} from "@/zotero/zotero-list-store.ts";
import { syncZoteroList } from "../support/parts/zotero/playwright.ts";
import { test } from "../support/playwright/fixtures.ts";
import { logIn } from "../support/playwright/log-in.ts";
import { addMember } from "../support/quests/quest-members-test-kit.ts";
import { named } from "../support/stable/named.ts";
import { click, revisit } from "../support/stable/playwright.ts";
import { addZoteroItem } from "../support/zotero/fake-zotero-kit.ts";
import {
  bookBib,
  fakeZoteroOrigin,
  type ZoteroQuest,
  zoteroListOf,
  zoteroQuest,
} from "../support/zotero/zotero-test-kit.ts";

const COPY: typeof ZOTERO_COPY.list = ZOTERO_COPY.list;
const ACTIONS = /^Actions for/u;
const AUSTEN = /^Austen/u;
const BRONTE = /^Brontë/u;
const CARROLL = /^Carroll/u;
const DEFOE = /^Defoe/u;
const DICKENS = /^Dickens/u;
const SOURCES = "Sources";
const SOURCE_COUNT = 12;
const BURIED_COUNT = 3;

const FOUR_BOOKS = [
  { bib: bookBib("Austen, Jane", "Emma") },
  { bib: bookBib("Brontë, Charlotte", "Jane Eyre") },
  { bib: bookBib("Carroll, Lewis", "Alice's Adventures in Wonderland") },
  { bib: bookBib("Dickens, Charles", "Great Expectations") },
];

function fourBooks(owner: User): Promise<ZoteroQuest> {
  return zoteroQuest(owner, { items: FOUR_BOOKS });
}

function listPath({ questId, listId }: ZoteroQuest): string {
  return `/quests/${questId}?section=${listId}`;
}

// The list's entries, in the order it shows them.
function entriesOn(page: Page): Locator {
  return page.getByRole(...named("list", "Reading")).getByRole("listitem");
}

// The Buried section's entries, in the order it shows them.
function buriedOn(page: Page): Locator {
  return page.getByRole(...named("list", COPY.buried)).getByRole("listitem");
}

async function idBy(
  quest: ZoteroQuest,
  author: RegExp,
): Promise<ZoteroReferenceId> {
  const zotero = await zoteroListOf(quest.owner, quest);
  const reference = zotero.references.find(({ entry }) =>
    author.test(plainText(entry)),
  );
  if (reference === undefined) {
    throw new Error(`No reference by ${author.toString()}`);
  }
  return reference.id;
}

async function buried(quest: ZoteroQuest, author: RegExp): Promise<void> {
  const referenceId = await idBy(quest, author);
  expect(
    await buryZoteroReference(quest.owner.id, { ...quest, referenceId }, true),
  ).toBe("saved");
}

// Chooses action in the menu of the reference by author, once the page
// has hydrated.
async function choose(
  page: Page,
  author: RegExp,
  action: string,
): Promise<void> {
  const button = page
    .getByRole("listitem")
    .filter({ hasText: author })
    .getByRole(...named("button", ACTIONS));
  await expect(button).toBeEnabled();
  await click(button);
  await click(page.getByRole(...named("menuitem", action)));
}

async function sources(owner: User, buriedCount = 0): Promise<ZoteroQuest> {
  const items = Array.from({ length: SOURCE_COUNT }, (_, index) => ({
    bib: bookBib("Austen, Jane", `Volume ${index + 1}`),
  }));
  const quest = await zoteroQuest(owner, { collection: SOURCES, items });
  const { references } = await zoteroListOf(owner, quest);
  await Promise.all(
    references.slice(0, buriedCount).map(async ({ id: referenceId }) => {
      expect(
        await buryZoteroReference(owner.id, { ...quest, referenceId }, true),
      ).toBe("saved");
    }),
  );
  return quest;
}

async function chooseVolume(
  page: Page,
  list: string,
  volume: number,
  action: string,
): Promise<void> {
  const entry = `Austen, Jane. Volume ${volume}. Example Press, 2020.`;
  const references = page.getByRole(...named("list", list));
  await click(references.getByRole(...named("button", COPY.actions(entry))));
  await click(page.getByRole(...named("menuitem", action)));
}

test.describe("use_case_bury_zotero_reference", () => {
  test("choosing Bury in Brontë's menu moves it under Buried", async ({
    account,
    page,
  }) => {
    const quest = await fourBooks(account);
    await logIn(page, account, listPath(quest));

    await choose(page, BRONTE, COPY.bury);

    await expect(entriesOn(page)).toHaveText([AUSTEN, CARROLL, DICKENS]);
    await expect(buriedOn(page)).toHaveText([BRONTE]);
  });

  test("choosing Unbury in Brontë's menu puts it back in its place", async ({
    account,
    page,
  }) => {
    const quest = await fourBooks(account);
    await buried(quest, BRONTE);
    await logIn(page, account, listPath(quest));

    await choose(page, BRONTE, COPY.unbury);

    await expect(entriesOn(page)).toHaveText([
      AUSTEN,
      BRONTE,
      CARROLL,
      DICKENS,
    ]);
    await expect(
      page.getByRole(...named("list", COPY.buried)),
    ).not.toBeAttached();
  });

  test("choosing Unbury after Austen moved to the end puts Brontë first", async ({
    account,
    page,
  }) => {
    const quest = await fourBooks(account);
    await buried(quest, BRONTE);
    const referenceId = await idBy(quest, AUSTEN);
    expect(
      await moveZoteroReference(
        account.id,
        { ...quest, referenceId },
        undefined,
      ),
    ).toBe("saved");
    await logIn(page, account, listPath(quest));

    await choose(page, BRONTE, COPY.unbury);

    await expect(entriesOn(page)).toHaveText([
      BRONTE,
      CARROLL,
      DICKENS,
      AUSTEN,
    ]);
  });

  test("a quest member sees Carroll under Buried", async ({
    account,
    otherAccount,
    page,
  }) => {
    const quest = await fourBooks(account);
    await addMember(account, quest.questId, otherAccount);
    await buried(quest, CARROLL);

    await logIn(page, otherAccount, listPath(quest));

    await expect(buriedOn(page)).toHaveText([CARROLL]);
    await expect(entriesOn(page)).toHaveText([AUSTEN, BRONTE, DICKENS]);
  });

  test("a sync keeps Dickens under Buried", async ({ account, page }) => {
    const quest = await fourBooks(account);
    await buried(quest, DICKENS);
    await addZoteroItem(fakeZoteroOrigin(), quest.account.zoteroUserId, {
      collections: [quest.collectionKey],
      bib: bookBib("Defoe, Daniel", "Robinson Crusoe"),
    });
    await logIn(page, account, listPath(quest));
    await syncZoteroList(page);

    await expect(entriesOn(page)).toHaveText([AUSTEN, BRONTE, CARROLL, DEFOE]);
    await expect(buriedOn(page)).toHaveText([DICKENS]);
  });

  test("burying three references lowers the List page count to nine", async ({
    account,
    page,
  }) => {
    const quest = await sources(account);
    await logIn(page, account, listPath(quest));
    await expect(
      page.getByText("12 references", { exact: true }),
    ).toBeVisible();

    await [1, 2, BURIED_COUNT].reduce(async (prior, volume) => {
      await prior;
      await chooseVolume(page, SOURCES, volume, COPY.bury);
    }, Promise.resolve());

    await expect(page.getByText("9 references", { exact: true })).toBeVisible();
    await expect(page.getByRole(...named("heading", "Buried 3"))).toBeVisible();
  });

  test("the Overview counts nine references, and pinned, folds the three buried", async ({
    account,
    page,
  }) => {
    const quest = await sources(account, BURIED_COUNT);
    await logIn(page, account, `/quests/${quest.questId}`);

    await expect(
      page
        .getByRole("row")
        .filter({ has: page.getByRole(...named("link", SOURCES)) }),
    ).toContainText("9 references");
    await click(
      page.getByRole(...named("button", QUEST_OVERVIEW_COPY.pin(SOURCES))),
    );
    const card = page.getByRole(...named("region", SOURCES));
    await expect(card).toContainText("9 references");
    await expect(
      card.getByRole(
        ...named("button", QUEST_OVERVIEW_COPY.pinned.buried(BURIED_COUNT)),
      ),
    ).toHaveAttribute("aria-expanded", "false");
  });

  test("unburying one reference raises the List page count to ten", async ({
    account,
    page,
  }) => {
    const quest = await sources(account, BURIED_COUNT);
    await logIn(page, account, listPath(quest));

    await chooseVolume(page, COPY.buried, 1, COPY.unbury);

    await expect(
      page.getByText("10 references", { exact: true }),
    ).toBeVisible();
  });

  test("a quest member sees the saved count after opening and reloading the List page", async ({
    account,
    otherAccount,
    page,
  }) => {
    const quest = await sources(account, BURIED_COUNT);
    await addMember(account, quest.questId, otherAccount);
    await logIn(page, otherAccount, listPath(quest));

    const count = page.getByText("9 references", { exact: true });
    await expect(count).toBeVisible();
    await revisit(page, "reload");
    await expect(count).toBeVisible();
  });

  test("burying the last reference leaves a count of zero", async ({
    account,
    page,
  }) => {
    const quest = await sources(account, SOURCE_COUNT - 1);
    await logIn(page, account, listPath(quest));

    await chooseVolume(page, SOURCES, SOURCE_COUNT, COPY.bury);

    await expect(page.getByText("0 references", { exact: true })).toBeVisible();
    await expect(
      page.getByRole(...named("heading", "Buried 12")),
    ).toBeVisible();
  });
});
