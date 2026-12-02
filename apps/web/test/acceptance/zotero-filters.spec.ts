// Issues #1306's and #1309's scenarios, one test each, through the built
// site and the run's fake Zotero (test/support/zotero/fake-zotero.ts): the
// Filter menu on a Zotero Collection list's page, which hides checked
// references, shows only the ones with notes, or shows the unchecked ones
// and the ones with notes. In each, a quest owner has a checkable
// Zotero Collection list of "Austen", "Brontë", "Carroll" and "Dickens";
// "Austen" and "Brontë" are checked, and "Brontë" and "Carroll" have notes.

import { expect, type Locator, type Page } from "@playwright/test";
import type { User } from "@/accounts/users-store.ts";
import { ZOTERO_COPY } from "@/ui/copy/zotero.ts";
import { plainText } from "@/zotero/works-cited.ts";
import type { ZoteroReferenceId } from "@/zotero/zotero.ts";
import {
  markZoteroReference,
  saveZoteroListSettings,
  saveZoteroNote,
} from "@/zotero/zotero-list-store.ts";
import { syncZoteroList } from "@/zotero/zotero-sync.ts";
import { test } from "../support/playwright/fixtures.ts";
import { logIn } from "../support/playwright/log-in.ts";
import { addMember } from "../support/quests/quest-members-test-kit.ts";
import { containing, named } from "../support/stable/named.ts";
import { click, fill, press } from "../support/stable/playwright.ts";
import {
  addZoteroNote,
  type FakeItemSeed,
} from "../support/zotero/fake-zotero-kit.ts";
import {
  bookBib,
  fakeZoteroOrigin,
  type ZoteroQuest,
  zoteroListOf,
  zoteroQuest,
} from "../support/zotero/zotero-test-kit.ts";

const Filters: typeof ZOTERO_COPY.filters = ZOTERO_COPY.filters;
const TAG = "read";
const REORDER_HANDLE = /^Reorder/u;
// The Filter button, with however many filters are on.
const FILTER_BUTTON = /^Filter(?:, \d+ on)?$/u;
const AUSTEN = /^Austen/u;
const BRONTE = /^Brontë/u;
const CARROLL = /^Carroll/u;
const DICKENS = /^Dickens/u;
const ALL: readonly RegExp[] = [AUSTEN, BRONTE, CARROLL, DICKENS];

const FOUR_BOOKS: readonly Omit<FakeItemSeed, "collections">[] = [
  { bib: bookBib("Austen, Jane", "Emma"), tags: [{ tag: TAG }] },
  { bib: bookBib("Brontë, Charlotte", "Jane Eyre"), tags: [{ tag: TAG }] },
  { bib: bookBib("Carroll, Lewis", "Alice's Adventures in Wonderland") },
  { bib: bookBib("Dickens, Charles", "Great Expectations") },
];

// The background's list, synced so that it holds Brontë's and Carroll's
// notes from Zotero.
async function fourBooks(owner: User): Promise<ZoteroQuest> {
  const quest = await zoteroQuest(owner, { items: FOUR_BOOKS, tag: TAG });
  const [, bronte = "", carroll = ""] = quest.itemKeys;
  const origin = fakeZoteroOrigin();
  const { zoteroUserId } = quest.account;
  await addZoteroNote(origin, zoteroUserId, bronte, "<p>The red-room.</p>");
  await addZoteroNote(origin, zoteroUserId, carroll, "<p>Tenniel plates.</p>");
  expect(await syncZoteroList(owner.id, quest.questId, quest.listId)).toBe(
    "synced",
  );
  return quest;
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

function listPath({ questId, listId }: ZoteroQuest): string {
  return `/quests/${questId}?section=${listId}`;
}

function referencesOn(page: Page): Locator {
  return page.getByRole(...named("list", "Reading"));
}

// The references in view, in order; their notes are list items of their own.
function entriesOn(page: Page): Locator {
  return referencesOn(page)
    .getByRole("listitem")
    .filter({
      has: page.getByRole(
        ...named("button", containing(ZOTERO_COPY.list.actions("").trim())),
      ),
    });
}

// Opens the Filter menu, once the page has hydrated, whatever is on.
async function openFilters(page: Page): Promise<void> {
  const button = page.getByRole(...named("button", FILTER_BUTTON));
  await expect(button).toBeEnabled();
  await click(button);
}

async function check(page: Page, name: string): Promise<void> {
  const item = page.getByRole(...named("menuitemcheckbox", name));
  await click(item);
  await expect(item).toHaveAttribute("aria-checked", "true");
}

// Turns on the filter named, and the second one when given, then closes
// the menu.
async function turnOn(
  page: Page,
  name: string,
  second?: string,
): Promise<void> {
  await openFilters(page);
  await check(page, name);
  if (second !== undefined) {
    await check(page, second);
  }
  await press(page, "Escape");
}

test.describe("use_case_filter_zotero_references", () => {
  test("choosing Hide checked shows Carroll and Dickens, and says 2 are hidden", {
    tag: "@product-outcome",
  }, async ({ account, page }) => {
    const quest = await fourBooks(account);
    await logIn(page, account, listPath(quest));

    await turnOn(page, Filters.hideChecked);

    await expect(entriesOn(page)).toHaveText([CARROLL, DICKENS]);
    await expect(page.getByText(Filters.hidden(2, ALL.length))).toBeVisible();
    await expect(
      page.getByRole(...named("button", Filters.openWith(1))),
    ).toBeVisible();
  });

  test("choosing Only with notes shows Brontë and Carroll", {
    tag: "@product-outcome",
  }, async ({ account, page }) => {
    const quest = await fourBooks(account);
    await logIn(page, account, listPath(quest));

    await turnOn(page, Filters.withNotes);

    await expect(entriesOn(page)).toHaveText([BRONTE, CARROLL]);
  });

  test("combining Hide checked with Only with notes shows Carroll", {
    tag: "@product-outcome",
  }, async ({ account, page }) => {
    const quest = await fourBooks(account);
    await logIn(page, account, listPath(quest));

    await turnOn(page, Filters.hideChecked, Filters.withNotes);

    await expect(entriesOn(page)).toHaveText([CARROLL]);
  });

  test("using Only with notes and a search for Br shows Brontë", {
    tag: "@product-outcome",
  }, async ({ account, page }) => {
    const quest = await fourBooks(account);
    await logIn(page, account, listPath(quest));

    await turnOn(page, Filters.withNotes);
    await fill(page.getByRole("searchbox"), "Br");

    await expect(entriesOn(page)).toHaveText([BRONTE]);
  });

  test("checking Dickens under Hide checked hides it until the filter is off", {
    tag: "@product-outcome",
  }, async ({ account, page }) => {
    const quest = await fourBooks(account);
    await logIn(page, account, listPath(quest));
    await turnOn(page, Filters.hideChecked);
    await expect(entriesOn(page)).toHaveText([CARROLL, DICKENS]);

    await click(
      entriesOn(page).filter({ hasText: DICKENS }).getByRole("checkbox"),
    );

    await expect(entriesOn(page)).toHaveText([CARROLL]);
    await openFilters(page);
    await click(
      page.getByRole(...named("menuitemcheckbox", Filters.hideChecked)),
    );
    await press(page, "Escape");
    await expect(entriesOn(page)).toHaveText(ALL);
  });

  test("a note on Dickens waiting to sync counts for Only with notes", {
    tag: "@product-outcome",
  }, async ({ account, page }) => {
    const quest = await fourBooks(account);
    const saved = await saveZoteroNote(
      account.id,
      { ...quest, referenceId: await idBy(quest, DICKENS), noteId: undefined },
      "Pip's expectations.",
    );
    expect(saved).toBe("saved");
    await logIn(page, account, listPath(quest));

    await turnOn(page, Filters.withNotes);

    await expect(entriesOn(page)).toHaveText([BRONTE, CARROLL, DICKENS]);
  });

  test("with Carroll checked, both filters match nothing and offer Clear filters", {
    tag: "@product-outcome",
  }, async ({ account, page }) => {
    const quest = await fourBooks(account);
    const marked = await markZoteroReference(
      account.id,
      { ...quest, referenceId: await idBy(quest, CARROLL) },
      true,
    );
    expect(marked).toBe("saved");
    await logIn(page, account, listPath(quest));

    await turnOn(page, Filters.hideChecked, Filters.withNotes);

    await expect(page.getByText(Filters.noMatch)).toBeVisible();
    await click(page.getByRole(...named("button", Filters.clear)));
    await expect(entriesOn(page)).toHaveText(ALL);
  });

  test("a list that isn't checkable offers Only with notes alone", {
    tag: "@product-outcome",
  }, async ({ account, page }) => {
    const quest = await fourBooks(account);
    const saved = await saveZoteroListSettings(account.id, quest, {
      name: "Reading",
      checkmarkTag: undefined,
    });
    expect(saved).toBe("saved");
    await logIn(page, account, listPath(quest));

    await openFilters(page);

    await expect(page.getByRole("menuitemcheckbox")).toHaveText([
      Filters.withNotes,
    ]);
  });

  test("choosing Only with notes shows Brontë and Carroll with no reorder handles", {
    tag: "@product-outcome",
  }, async ({ account, page }) => {
    const quest = await fourBooks(account);
    await logIn(page, account, listPath(quest));

    await turnOn(page, Filters.withNotes);

    await expect(entriesOn(page)).toHaveText([BRONTE, CARROLL]);
    await expect(
      referencesOn(page).getByRole(...named("button", REORDER_HANDLE)),
    ).toHaveCount(0);
  });

  test("the owner's Hide checked leaves the member's list whole", {
    tag: "@product-outcome",
  }, async ({ account, otherAccount, page, newDevice }) => {
    const quest = await fourBooks(account);
    await addMember(account, quest.questId, otherAccount);
    await logIn(page, account, listPath(quest));

    await turnOn(page, Filters.hideChecked);
    await expect(entriesOn(page)).toHaveText([CARROLL, DICKENS]);

    const members = await (await newDevice()).newPage();
    await logIn(members, otherAccount, listPath(quest));
    await expect(entriesOn(members)).toHaveText(ALL);
  });

  test("choosing Unchecked or with notes shows Brontë, Carroll and Dickens, and says 1 is hidden", {
    tag: "@product-outcome",
  }, async ({ account, page }) => {
    const quest = await fourBooks(account);
    await logIn(page, account, listPath(quest));

    await turnOn(page, Filters.uncheckedOrNotes);

    await expect(entriesOn(page)).toHaveText([BRONTE, CARROLL, DICKENS]);
    await expect(page.getByText(Filters.hidden(1, ALL.length))).toBeVisible();
  });

  test("checking Dickens under Unchecked or with notes hides it", {
    tag: "@product-outcome",
  }, async ({ account, page }) => {
    const quest = await fourBooks(account);
    await logIn(page, account, listPath(quest));
    await turnOn(page, Filters.uncheckedOrNotes);
    await expect(entriesOn(page)).toHaveText([BRONTE, CARROLL, DICKENS]);

    await click(
      entriesOn(page).filter({ hasText: DICKENS }).getByRole("checkbox"),
    );

    await expect(entriesOn(page)).toHaveText([BRONTE, CARROLL]);
  });

  test("a note on Austen waiting to sync keeps it under Unchecked or with notes", {
    tag: "@product-outcome",
  }, async ({ account, page }) => {
    const quest = await fourBooks(account);
    const saved = await saveZoteroNote(
      account.id,
      { ...quest, referenceId: await idBy(quest, AUSTEN), noteId: undefined },
      "Box Hill.",
    );
    expect(saved).toBe("saved");
    await logIn(page, account, listPath(quest));

    await turnOn(page, Filters.uncheckedOrNotes);

    await expect(entriesOn(page)).toHaveText(ALL);
  });

  test("combining Unchecked or with notes with Hide checked shows Carroll and Dickens", {
    tag: "@product-outcome",
  }, async ({ account, page }) => {
    const quest = await fourBooks(account);
    await logIn(page, account, listPath(quest));

    await turnOn(page, Filters.uncheckedOrNotes, Filters.hideChecked);

    await expect(entriesOn(page)).toHaveText([CARROLL, DICKENS]);
  });
});
