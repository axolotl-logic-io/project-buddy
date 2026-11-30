// Issue #1314's scenarios, one test each, through the built site and the
// run's fake Zotero (test/support/zotero/fake-zotero.ts): burying a Zotero
// Collection list's references under Buried with their actions menus, and
// unburying them back to their places. In each, a quest owner has a Zotero
// Collection list of the references "Austen", "Brontë", "Carroll" and
// "Dickens", in that order.
import { expect, type Locator, type Page } from "@playwright/test";
import type { User } from "@/accounts/users-store.ts";
import { ZOTERO_COPY } from "@/ui/copy/zotero.ts";
import { plainText } from "@/zotero/works-cited.ts";
import type { ZoteroReferenceId } from "@/zotero/zotero.ts";
import {
  buryZoteroReference,
  moveZoteroReference,
} from "@/zotero/zotero-list-store.ts";
import { test } from "../support/playwright/fixtures.ts";
import { logIn } from "../support/playwright/log-in.ts";
import { addMember } from "../support/quests/quest-members-test-kit.ts";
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
  return page.getByRole("list", { name: "Reading" }).getByRole("listitem");
}

// The Buried section's entries, in the order it shows them.
function buriedOn(page: Page): Locator {
  return page.getByRole("list", { name: COPY.buried }).getByRole("listitem");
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
    throw new Error(`No reference by ${author}`);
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
    .getByRole("button", { name: ACTIONS });
  await expect(button).toBeEnabled();
  await button.click();
  await page.getByRole("menuitem", { name: action }).click();
}

test.describe("use_case_bury_zotero_reference", () => {
  test("Bury in Brontë's menu moves it under Buried", {
    tag: "@product-outcome",
  }, async ({ account, page }) => {
    const quest = await fourBooks(account);
    await logIn(page, account, listPath(quest));

    await choose(page, BRONTE, COPY.bury);

    await expect(entriesOn(page)).toHaveText([AUSTEN, CARROLL, DICKENS]);
    await expect(buriedOn(page)).toHaveText([BRONTE]);
  });

  test("Unbury in Brontë's menu puts it back in its place", {
    tag: "@product-outcome",
  }, async ({ account, page }) => {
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
      page.getByRole("list", { name: COPY.buried }),
    ).not.toBeAttached();
  });

  test("Unbury after Austen moved to the end puts Brontë first", {
    tag: "@product-outcome",
  }, async ({ account, page }) => {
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

  test("a quest member sees Carroll under Buried", {
    tag: "@product-outcome",
  }, async ({ account, otherAccount, page }) => {
    const quest = await fourBooks(account);
    await addMember(account, quest.questId, otherAccount);
    await buried(quest, CARROLL);

    await logIn(page, otherAccount, listPath(quest));

    await expect(buriedOn(page)).toHaveText([CARROLL]);
    await expect(entriesOn(page)).toHaveText([AUSTEN, BRONTE, DICKENS]);
  });

  test("a sync keeps Dickens under Buried", {
    tag: "@product-outcome",
  }, async ({ account, page }) => {
    const quest = await fourBooks(account);
    await buried(quest, DICKENS);
    // A new work, whose arrival shows the sync has finished.
    await addZoteroItem(fakeZoteroOrigin(), quest.account.zoteroUserId, {
      collections: [quest.collectionKey],
      bib: bookBib("Defoe, Daniel", "Robinson Crusoe"),
    });
    await logIn(page, account, listPath(quest));
    const sync = page.getByRole("button", { name: COPY.sync });
    await expect(sync).toBeEnabled();

    await sync.click();

    await expect(entriesOn(page)).toHaveText([AUSTEN, BRONTE, CARROLL, DEFOE]);
    await expect(buriedOn(page)).toHaveText([DICKENS]);
  });
});
