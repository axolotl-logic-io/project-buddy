import { expect, type Page } from "@playwright/test";
import { readZoteroOrigins } from "@/env.ts";
import { HOME_COPY } from "@/ui/copy/home.ts";
import { QUEST_OVERVIEW_COPY } from "@/ui/copy/quest-overview.ts";
import { ZOTERO_COPY } from "@/ui/copy/zotero.ts";
import { newListKindName } from "../support/parts/new-list/names.ts";
import { syncZoteroList } from "../support/parts/zotero/playwright.ts";
import { test } from "../support/playwright/fixtures.ts";
import { logIn } from "../support/playwright/log-in.ts";
// Connecting Zotero and importing a collection, through the built site and
// the run's fake Zotero (test/support/zotero/fake-zotero.ts), whose origin
// playwright.config.ts copies into ZOTERO_API_ORIGIN. The server tests
// (test/component-integration/zotero/zotero-lists.server.test.ts) cover
// each case's rules; this test covers the OAuth round trip through the
// browser and the pages it lands on.
import { named } from "../support/stable/named.ts";
import {
  check,
  click,
  fill,
  open,
  press,
  revisit,
} from "../support/stable/playwright.ts";
import { requireTestCondition } from "../support/test-condition.ts";
import { ZOTERO_CONSENT } from "../support/zotero/fake-zotero.ts";
import {
  addZoteroCollection,
  addZoteroItem,
  addZoteroUser,
} from "../support/zotero/fake-zotero-kit.ts";
import { bookBib, zoteroQuest } from "../support/zotero/zotero-test-kit.ts";

// Where the fake Zotero listens (test/support/zotero/fake-zotero.ts).
const FAKE_ZOTERO_HOST = "http://127.0.0.1:";
// The Reading collection's choice, named for it and then its count.
const READING = /^Reading/u;

async function runtimePrefetch(page: Page, path: string): Promise<string> {
  // Request the runtime App Shell data the router can use on navigation.
  const response = await page.request.get(path, {
    headers: { rsc: "1", "next-router-prefetch": "2" },
  });
  await expect(response).toBeOK();
  const { "content-type": contentType } = response.headers();
  expect(contentType).toContain("text/x-component");
  return response.text();
}

test.describe("use_case_create_zotero_collection_list", () => {
  test("connect Zotero, then Create and sync a collection as a list", async ({
    account,
    page,
    testData,
  }) => {
    const origin = readZoteroOrigins().api;
    // Seeding goes to the fake alone, never to zotero.org.
    requireTestCondition(
      origin.startsWith(FAKE_ZOTERO_HOST),
      `The fake Zotero didn't start; Zotero is at ${origin}`,
    );
    const username = `reader-${crypto.randomUUID()}`;
    const zoteroUserId = await addZoteroUser(origin, username);
    const reading = await addZoteroCollection(origin, zoteroUserId, "Reading");
    await addZoteroItem(origin, zoteroUserId, {
      collections: [reading],
      bib: "Austen, Jane. <i>Emma</i>. Penguin, 2003.",
    });
    const quest = await testData.quest("Thesis");
    await logIn(page, account);

    // The dialog's second step, named for a Zotero Collection list.
    const setup = page.getByRole(
      ...named(
        "dialog",
        QUEST_OVERVIEW_COPY.newList.titleOf("zotero-collection"),
      ),
    );

    const connect = setup.getByRole(
      ...named("button", ZOTERO_COPY.setup.connect),
    );

    await test.step("declining in Zotero returns to the New list dialog to try again", async () => {
      await open(page, `/quests/${quest.id}`);
      await click(
        page
          .getByRole(...named("form", QUEST_OVERVIEW_COPY.addBox.label))
          .getByRole(...named("button", QUEST_OVERVIEW_COPY.addBox.newList)),
      );
      const kinds = page.getByRole(
        ...named("dialog", QUEST_OVERVIEW_COPY.newList.title),
      );
      await check(
        kinds.getByRole(
          ...named("radio", newListKindName("zotero-collection")),
        ),
      );
      await click(
        kinds.getByRole(...named("button", QUEST_OVERVIEW_COPY.newList.next)),
      );
      await click(connect, { state: "pending" });
      await click(page.getByRole(...named("button", ZOTERO_CONSENT.deny)), {
        state: "server",
      });
      await expect(
        setup.getByText(ZOTERO_COPY.setup.connectFailed),
      ).toBeVisible();
    });

    await test.step("approving in Zotero shows the account's collections", async () => {
      await click(connect, { state: "pending" });
      await fill(page.getByLabel("Username"), username, { state: "server" });
      await click(page.getByRole(...named("button", ZOTERO_CONSENT.allow)), {
        state: "server",
      });
      await expect(
        setup.getByText(ZOTERO_COPY.setup.connectedNow),
      ).toBeAttached();
      await expect(
        setup.getByText(ZOTERO_COPY.setup.connected(username)),
      ).toBeAttached();
      await expect(
        setup.getByText(ZOTERO_COPY.setup.steps.connectedAs(username), {
          exact: true,
        }),
      ).toBeVisible();
    });

    await test.step("Create and sync opens the new list with its entries", async () => {
      await page.setViewportSize({ width: 320, height: 640 });
      await check(setup.getByRole(...named("radio", READING)));
      await check(
        setup.getByRole(...named("checkbox", ZOTERO_COPY.setup.checkable)),
      );
      await fill(
        setup.getByLabel(ZOTERO_COPY.setup.tag, { exact: true }),
        "read",
      );
      const create = setup.getByRole(
        ...named("button", ZOTERO_COPY.setup.create),
      );
      await expect(create).toBeInViewport();
      await click(create);
      await expect(
        page.getByRole(...named("heading", "Reading", { level: 2 })),
      ).toBeVisible();
      const references = page.getByRole(...named("list", "Reading"));
      await expect(references.getByText("Emma", { exact: true })).toBeVisible();
      await expect(
        page.getByRole(...named("button", ZOTERO_COPY.list.sync)),
      ).toBeVisible();
    });

    await test.step("a note written here waits for Sync, then goes to Zotero", async () => {
      const entry = "Austen, Jane. Emma. Penguin, 2003.";
      await click(
        page.getByRole(...named("button", ZOTERO_COPY.notes.addFor(entry))),
      );
      await fill(
        page.getByRole(...named("textbox", ZOTERO_COPY.notes.field(entry))),
        "Box Hill & the picnic.",
      );
      await click(page.getByRole(...named("button", ZOTERO_COPY.notes.save)));
      await expect(page.getByText(ZOTERO_COPY.notes.waiting)).toBeVisible();
      await expect(
        page.getByText(ZOTERO_COPY.list.pending({ marks: 0, notes: 1 })),
      ).toBeVisible();
      await syncZoteroList(page);
      await expect(
        page.getByText(ZOTERO_COPY.notes.inZotero, { exact: true }),
      ).toBeVisible();
    });

    await test.step("runtime prefetch includes Zotero references and setup choices", async () => {
      const { pathname, search } = new URL(page.url());
      const list = await runtimePrefetch(page, `${pathname}${search}`);
      expect(list).toContain("Austen, Jane.");
      expect(list).toContain("Box Hill & the picnic.");
      expect(
        await runtimePrefetch(page, `/quests/${quest.id}?section=zotero`),
      ).toContain('"name":"Reading"');
    });
  });
});

test.describe("use_case_filter_zotero_references", () => {
  test("going Back restores the filter and reloading shows the full collection", {
    tag: ["@navigation-context", "@webkit"],
  }, async ({ account, page }) => {
    const { questId, listId } = await zoteroQuest(account, {
      tag: "read",
      items: [
        { bib: bookBib("Austen, Jane", "Emma"), tags: [{ tag: "read" }] },
        { bib: bookBib("Carroll, Lewis", "Alice") },
      ],
    });
    await logIn(page, account, `/quests/${questId}?section=${listId}`);
    const { filters } = ZOTERO_COPY;
    const references = page.getByRole(...named("list", "Reading"));
    const checked = references.getByText("Emma", { exact: true });

    await expect(checked).toBeVisible();
    await click(page.getByRole(...named("button", filters.open)));
    await click(
      page.getByRole(...named("menuitemcheckbox", filters.hideChecked)),
    );
    await press(page, "Escape");
    await expect(checked).toHaveCount(0);

    await click(page.getByRole(...named("link", HOME_COPY.headerLink)));
    await expect(
      page.getByRole(...named("heading", HOME_COPY.heading)),
    ).toBeVisible();
    await revisit(page, "back");

    await expect(references.getByText("Alice", { exact: true })).toBeVisible();
    await expect(checked).toHaveCount(0);
    await expect(
      page.getByRole(...named("button", filters.openWith(1))),
    ).toBeVisible();

    await revisit(page, "reload");

    await expect(checked).toBeVisible();
    await expect(references.getByText("Alice", { exact: true })).toBeVisible();
    await expect(
      page.getByRole(...named("button", filters.open)),
    ).toBeVisible();
  });
});
