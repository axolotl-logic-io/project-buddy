import { expect } from "@playwright/test";
import { readZoteroOrigins } from "@/env.ts";
import { QUEST_OVERVIEW_COPY } from "@/ui/copy/quest-overview.ts";
import { ZOTERO_COPY } from "@/ui/copy/zotero.ts";
import { readAccess } from "@/zotero/zotero-api.ts";
import { saveZoteroConnection } from "@/zotero/zotero-connection-store.ts";
import { processSetting } from "../../../../scripts/node-environment.ts";
import { newListKindName } from "../support/parts/new-list/names.ts";
import { test } from "../support/playwright/fixtures.ts";
import { logIn } from "../support/playwright/log-in.ts";
import { containing, named } from "../support/stable/named.ts";
import { check, click } from "../support/stable/playwright.ts";
import { requireTestCondition } from "../support/test-condition.ts";

test.describe("collection import from the Zotero Web API", () => {
  test("imports a reference when the owner chooses Create and sync", async ({
    account,
    page,
    testData,
  }) => {
    const key = processSetting("zoteroTestKey")?.trim();
    const collection = processSetting("zoteroTestCollection")?.trim();
    const reference = processSetting("zoteroTestReference")?.trim();
    requireTestCondition(
      key !== undefined &&
        key !== "" &&
        collection !== undefined &&
        collection !== "" &&
        reference !== undefined &&
        reference !== "",
      "Set PB_ZOTERO_TEST_KEY, PB_ZOTERO_TEST_COLLECTION and PB_ZOTERO_TEST_REFERENCE.",
    );
    requireTestCondition(
      readZoteroOrigins().api === "https://api.zotero.org",
      "Run the Zotero test with api.zotero.org as ZOTERO_API_ORIGIN.",
    );

    const access = await readAccess(key);
    requireTestCondition(!access.write, "Use a read-only Zotero API key.");
    await saveZoteroConnection(account.id, key, access);
    const quest = await testData.quest("Reading");
    await logIn(page, account, `/quests/${quest.id}`);
    await click(
      page.getByRole(...named("button", QUEST_OVERVIEW_COPY.allLists.newList)),
    );
    const kinds = page.getByRole(
      ...named("dialog", QUEST_OVERVIEW_COPY.newList.title),
    );
    await check(
      kinds.getByRole(...named("radio", newListKindName("zotero-collection"))),
    );
    await click(
      kinds.getByRole(...named("button", QUEST_OVERVIEW_COPY.newList.next)),
    );
    const setup = page.getByRole(
      ...named(
        "dialog",
        QUEST_OVERVIEW_COPY.newList.titleOf("zotero-collection"),
      ),
    );
    await check(setup.getByRole(...named("radio", containing(collection))));
    await click(setup.getByRole(...named("button", ZOTERO_COPY.setup.create)));

    await expect(
      page.getByRole(...named("heading", collection, { level: 2 })),
    ).toBeVisible();
    await expect(
      page.getByRole(...named("list", collection)).getByText(reference),
    ).toBeVisible();
  });
});
