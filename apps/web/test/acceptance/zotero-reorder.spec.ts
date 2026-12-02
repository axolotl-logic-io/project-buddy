// Issue #1298's scenarios, one test each, through the built site and the
// run's fake Zotero (test/support/zotero/fake-zotero.ts): dragging or
// arrow-keying a Zotero Collection list's references into the quest's own
// order, and the order a sync leaves. In each, a quest owner has a Zotero
// Collection list of the references "Austen", "Brontë" and "Carroll", in
// that Works Cited order.

import { expect, type Locator, type Page } from "@playwright/test";
import type { User } from "@/accounts/users-store.ts";
import { ZOTERO_COPY } from "@/ui/copy/zotero.ts";
import { plainText } from "@/zotero/works-cited.ts";
import type { ZoteroReferenceId } from "@/zotero/zotero.ts";
import {
  moveZoteroReference,
  type ZoteroList,
} from "@/zotero/zotero-list-store.ts";
import { test } from "../support/playwright/fixtures.ts";
import { logIn } from "../support/playwright/log-in.ts";
import { addMember } from "../support/quests/quest-members-test-kit.ts";
import { named } from "../support/stable/named.ts";
import {
  click,
  drag,
  fill,
  focus,
  press,
  revisit,
} from "../support/stable/playwright.ts";
import {
  addZoteroItem,
  editZoteroItem,
} from "../support/zotero/fake-zotero-kit.ts";
import {
  bookBib,
  fakeZoteroOrigin,
  type ZoteroQuest,
  zoteroListOf,
  zoteroQuest,
} from "../support/zotero/zotero-test-kit.ts";

const REORDER_HANDLE = /^Reorder/u;
const AUSTEN = /^Austen/u;
const BAUM = /^Baum/u;
const BRONTE = /^Brontë/u;
const CARROLL = /^Carroll/u;
const DEFOE = /^Defoe/u;
const DICKENS = /^Dickens/u;

// Added to Zotero out of Works Cited order, which the import sorts.
const THREE_BOOKS = [
  { bib: bookBib("Carroll, Lewis", "Alice's Adventures in Wonderland") },
  { bib: bookBib("Austen, Jane", "Emma") },
  { bib: bookBib("Brontë, Charlotte", "Jane Eyre") },
];

function threeBooks(owner: User): Promise<ZoteroQuest> {
  return zoteroQuest(owner, { items: THREE_BOOKS });
}

function listPath({ questId, listId }: ZoteroQuest): string {
  return `/quests/${questId}?section=${listId}`;
}

function referencesOn(page: Page): Locator {
  return page.getByRole(...named("list", "Reading"));
}

function referenceBy(page: Page, author: RegExp): Locator {
  return referencesOn(page).getByRole("listitem").filter({ hasText: author });
}

// The reference's handle, once the page has hydrated and it takes moves.
async function handleOf(page: Page, author: RegExp): Promise<Locator> {
  const handle = referenceBy(page, author).getByRole(
    ...named("button", REORDER_HANDLE),
  );
  await expect(handle).toBeEnabled();
  return handle;
}

// The list's entries, in the order it shows them.
function entriesOn(page: Page): Locator {
  return referencesOn(page).getByRole("listitem");
}

// Adds a book by author to the quest's collection in Zotero.
async function joins(quest: ZoteroQuest, author: string): Promise<void> {
  await addZoteroItem(fakeZoteroOrigin(), quest.account.zoteroUserId, {
    collections: [quest.collectionKey],
    bib: bookBib(author, "Collected Works"),
  });
}

// Takes the book by author out of the quest's collection in Zotero.
async function leaves(quest: ZoteroQuest, author: RegExp): Promise<void> {
  const index = THREE_BOOKS.findIndex(({ bib }) => author.test(bib));
  const key = quest.itemKeys[index];
  if (key === undefined) {
    throw new Error(`No book by ${author}`);
  }
  await editZoteroItem(fakeZoteroOrigin(), quest.account.zoteroUserId, key, {
    collections: [],
  });
}

function idBy(zotero: ZoteroList, author: RegExp): ZoteroReferenceId {
  const reference = zotero.references.find(({ entry }) =>
    author.test(plainText(entry)),
  );
  if (reference === undefined) {
    throw new Error(`No reference by ${author}`);
  }
  return reference.id;
}

async function sync(page: Page): Promise<void> {
  const button = page.getByRole(...named("button", ZOTERO_COPY.list.sync));
  await expect(button).toBeEnabled();
  await click(button);
}

test.describe("use_case_reorder_zotero_references", () => {
  test("the owner drags Carroll above Austen, and the order stays after a reload", {
    tag: "@product-outcome",
  }, async ({ account, page }) => {
    const quest = await threeBooks(account);
    await logIn(page, account, listPath(quest));

    await drag(await handleOf(page, CARROLL), referenceBy(page, AUSTEN), {
      targetPosition: { x: 8, y: 2 },
    });

    await expect(entriesOn(page)).toHaveText([CARROLL, AUSTEN, BRONTE]);
    await revisit(page, "reload");
    await expect(entriesOn(page)).toHaveText([CARROLL, AUSTEN, BRONTE]);
  });

  test("the owner presses down on Austen's handle, which keeps focus", {
    tag: "@keyboard-focus",
  }, async ({ account, page }) => {
    const quest = await threeBooks(account);
    await logIn(page, account, listPath(quest));
    const austen = await handleOf(page, AUSTEN);

    await focus(austen);
    await press(page, "ArrowDown");

    await expect(entriesOn(page)).toHaveText([BRONTE, AUSTEN, CARROLL]);
    await expect(austen).toBeFocused();
  });

  test("a member drags Carroll above Austen, and the owner sees it", {
    tag: "@product-outcome",
  }, async ({ account, otherAccount, page, newDevice }) => {
    const quest = await threeBooks(account);
    await addMember(account, quest.questId, otherAccount);
    await logIn(page, otherAccount, listPath(quest));

    await drag(await handleOf(page, CARROLL), referenceBy(page, AUSTEN), {
      targetPosition: { x: 8, y: 2 },
    });
    await expect(entriesOn(page)).toHaveText([CARROLL, AUSTEN, BRONTE]);

    const owners = await (await newDevice()).newPage();
    await logIn(owners, account, listPath(quest));
    await expect(entriesOn(owners)).toHaveText([CARROLL, AUSTEN, BRONTE]);
  });

  test("a search for Br shows Brontë with no reorder handle", {
    tag: "@product-outcome",
  }, async ({ account, page }) => {
    const quest = await threeBooks(account);
    await logIn(page, account, listPath(quest));
    await handleOf(page, AUSTEN);

    await fill(page.getByRole("searchbox"), "Br");

    await expect(entriesOn(page)).toHaveText([BRONTE]);
    await expect(
      referencesOn(page).getByRole(...named("button", REORDER_HANDLE)),
    ).toHaveCount(0);
  });
});

test.describe("use_case_sync_zotero_collection_list", () => {
  test("a sync keeps a reordered list's order, adding new works at the end", {
    tag: "@product-outcome",
  }, async ({ account, page }) => {
    const quest = await threeBooks(account);
    const imported = await zoteroListOf(account, quest);
    const moved = await moveZoteroReference(
      account.id,
      { ...quest, referenceId: idBy(imported, CARROLL) },
      idBy(imported, AUSTEN),
    );
    expect(moved).toBe("saved");
    await leaves(quest, BRONTE);
    await joins(quest, "Dickens, Charles");
    await joins(quest, "Defoe, Daniel");
    await logIn(page, account, listPath(quest));

    await sync(page);

    await expect(entriesOn(page)).toHaveText([CARROLL, AUSTEN, DEFOE, DICKENS]);
  });

  test("a sync puts a new work of an unreordered list in Works Cited order", {
    tag: "@product-outcome",
  }, async ({ account, page }) => {
    const quest = await threeBooks(account);
    await joins(quest, "Baum, L. Frank");
    await logIn(page, account, listPath(quest));

    await sync(page);

    await expect(entriesOn(page)).toHaveText([AUSTEN, BAUM, BRONTE, CARROLL]);
  });
});
