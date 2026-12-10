// The development command's sign-in links, against the test database: the
// site reads each link as its account's. A new address gets an invited
// account, so the link asks for a name, and an existing account keeps its
// state.
import { eq } from "drizzle-orm";
import { describe, expect, test } from "vitest";
import { readSignInLinkUser } from "@/accounts/sign-in-links.ts";
import { findUserByEmail } from "@/accounts/users-store.ts";
import { getDb } from "@/db/client.ts";
import { users } from "@/db/tables/users.ts";
import { readDatabaseUrl } from "@/env.ts";
import {
  readListItemsNow,
  writeListContents,
} from "@/lists/list-item-store.ts";
import { readLists } from "@/lists/list-store.ts";
import { QUEST_NAME } from "@/quests/quest-name.ts";
import { listQuests, renameQuest } from "@/quests/store.ts";
import { DEVELOPER_EMAIL } from "../../../../scripts/development/environment.ts";
import { createSignInLink } from "../../../../scripts/development/sign-in-link.ts";
import { requireTestCondition } from "../../../support/test-condition.ts";
import {
  createTestAccount,
  testAddress,
  testUser,
} from "../../../support/test-database/user-test-kit.ts";

const ORIGIN = "http://localhost:3000";

function tokenOf(link: URL): string {
  return link.searchParams.get("token") ?? "";
}

describe("sign in link", () => {
  test("a new address gets an invited account, which its link signs in to finish sign-up", async () => {
    const address = testAddress();
    const link = await createSignInLink(readDatabaseUrl(), ORIGIN, address);

    expect(link.origin).toBe(ORIGIN);

    const account = await findUserByEmail(address);

    requireTestCondition(
      account !== undefined,
      "The invited account was saved",
    );

    expect(account.accountState).toBe("invited");
    await expect(listQuests(account.id)).resolves.toStrictEqual([]);
    await expect(
      readSignInLinkUser(tokenOf(link), new Date()),
    ).resolves.toStrictEqual({
      id: account.id,
      sessionEpoch: 0,
      needsName: true,
    });
  });

  test("an existing account keeps its state, and its link signs it in", async () => {
    const user = await testUser();
    const link = await createSignInLink(readDatabaseUrl(), ORIGIN, user.email);

    await expect(
      readSignInLinkUser(tokenOf(link), new Date()),
    ).resolves.toStrictEqual({
      id: user.id,
      sessionEpoch: user.sessionEpoch,
      needsName: false,
    });
  });

  test("an existing developer account gets one editable example quest", async () => {
    const developer = await createTestAccount(DEVELOPER_EMAIL);
    function signIn(): Promise<URL> {
      return createSignInLink(readDatabaseUrl(), ORIGIN, developer.email);
    }

    try {
      await Promise.all([signIn(), signIn()]);

      const examples = await listQuests(developer.id);

      expect(examples).toHaveLength(1);

      const [quest] = examples;
      requireTestCondition(quest !== undefined, "The example quest was saved");
      const scrolls = await readLists(developer.id, quest.id);

      expect(scrolls.map(({ type }) => type)).toStrictEqual([
        "task",
        "plain",
        "quick-note",
        "tally",
        "date",
      ]);

      const contents = await Promise.all(
        scrolls.map(({ id }) => readListItemsNow(developer.id, quest.id, id)),
      );

      expect(contents.every((items) => items.length > 0)).toBe(true);

      const [tasks] = scrolls;
      requireTestCondition(
        tasks !== undefined,
        "The example task scroll was saved",
      );
      const [imprints] = contents;
      requireTestCondition(
        imprints !== undefined,
        "The example tasks were saved",
      );

      expect(
        imprints
          .filter(({ recurring }) => recurring)
          .map(({ cadence }) => cadence),
      ).toStrictEqual(["daily", "weekly", "monthly"]);

      const name = QUEST_NAME.parse("My balcony garden");
      await renameQuest(developer.id, quest.id, name);
      const text = "Compare planter prices";
      const added = await writeListContents(developer.id, quest.id, tasks.id, {
        kind: "add",
        text,
      });

      expect(added.result).toBe("saved");

      await signIn();

      await expect(listQuests(developer.id)).resolves.toMatchObject([
        { id: quest.id, name },
      ]);

      const after = await readListItemsNow(developer.id, quest.id, tasks.id);

      expect(after).toHaveLength(imprints.length + 1);
      expect(after).toStrictEqual(
        expect.arrayContaining([
          expect.objectContaining({ text, taskNumber: imprints.length + 1 }),
        ]),
      );
    } finally {
      await getDb().delete(users).where(eq(users.id, developer.id));
    }
  });
});
