// Reordering a Zotero Collection list's references against the test
// database and the run's fake Zotero (test/support/zotero/fake-zotero.ts):
// who in a quest may move a reference, and the order a sync leaves.
import { describe, expect, test } from "vitest";
import type { User } from "@/accounts/users-store.ts";
import { plainText } from "@/zotero/works-cited.ts";
import type { ZoteroReferenceId } from "@/zotero/zotero.ts";
import {
  moveZoteroReference,
  readZoteroList,
  type ZoteroList,
} from "@/zotero/zotero-list-store.ts";
import { syncZoteroList } from "@/zotero/zotero-sync.ts";
import {
  addInvitee,
  addMember,
  addRemovedMember,
} from "../../support/quests/quest-members-test-kit.ts";
import { testUser } from "../../support/test-database/user-test-kit.ts";
import {
  addZoteroItem,
  editZoteroItem,
  zoteroNoteWrites,
  zoteroTagWrites,
} from "../../support/zotero/fake-zotero-kit.ts";
import {
  bookBib,
  fakeZoteroOrigin,
  type ZoteroQuest,
  zoteroListOf,
  zoteroQuest,
} from "../../support/zotero/zotero-test-kit.ts";
import { writeExpiresRead } from "../test-database/read-cache-test-kit.ts";

// Austen, Brontë and Carroll, in that Works Cited order.
const THREE_BOOKS = [
  { bib: bookBib("Carroll, Lewis", "Alice's Adventures in Wonderland") },
  { bib: bookBib("Austen, Jane", "Emma") },
  { bib: bookBib("Brontë, Charlotte", "Jane Eyre") },
];

// Each reference's author, in the list's order.
function authorsOf(zotero: ZoteroList): string[] {
  return zotero.references.map(({ entry }) =>
    plainText(entry).slice(0, plainText(entry).indexOf(",")),
  );
}

function idOf(zotero: ZoteroList, author: string): ZoteroReferenceId {
  const reference = zotero.references.find(({ entry }) =>
    plainText(entry).startsWith(author),
  );
  if (reference === undefined) {
    throw new Error(`No reference by ${author}`);
  }
  return reference.id;
}

function move(
  user: User,
  quest: ZoteroQuest,
  referenceId: ZoteroReferenceId,
  before: ZoteroReferenceId | undefined,
): ReturnType<typeof moveZoteroReference> {
  return moveZoteroReference(
    user.id,
    { questId: quest.questId, listId: quest.listId, referenceId },
    before,
  );
}

async function sync(quest: ZoteroQuest): Promise<void> {
  const synced = await syncZoteroList(
    quest.owner.id,
    quest.questId,
    quest.listId,
  );
  if (synced !== "synced") {
    throw new Error(`The sync answered ${synced}`);
  }
}

// Adds a book by author to the quest's collection in Zotero.
async function joins(quest: ZoteroQuest, author: string): Promise<void> {
  await addZoteroItem(fakeZoteroOrigin(), quest.account.zoteroUserId, {
    collections: [quest.collectionKey],
    bib: bookBib(author, "Collected Works"),
  });
}

describe("use_case_reorder_zotero_references", () => {
  test("the owner and members share one order; no one else can move", async () => {
    expect.hasAssertions();

    const [owner, member, invitee, removed, stranger] = await Promise.all([
      testUser(),
      testUser(),
      testUser(),
      testUser(),
      testUser(),
    ]);
    const quest = await zoteroQuest(owner, { items: THREE_BOOKS });
    await addMember(owner, quest.questId, member);
    await addInvitee(owner, quest.questId, invitee);
    await addRemovedMember(owner, quest.questId, removed);
    const imported = await zoteroListOf(owner, quest);

    expect(authorsOf(imported)).toStrictEqual(["Austen", "Brontë", "Carroll"]);

    const austen = idOf(imported, "Austen");
    const bronte = idOf(imported, "Brontë");
    const carroll = idOf(imported, "Carroll");

    // The owner's move, which the member sees.
    await expect(
      writeExpiresRead(
        () => zoteroListOf(member, quest),
        async () => {
          await expect(move(owner, quest, carroll, austen)).resolves.toBe(
            "saved",
          );
        },
      ),
    ).resolves.toBe(true);
    expect(authorsOf(await zoteroListOf(member, quest))).toStrictEqual([
      "Carroll",
      "Austen",
      "Brontë",
    ]);

    // A member's move to the end, which the owner sees.
    await expect(
      writeExpiresRead(
        () => zoteroListOf(owner, quest),
        async () => {
          await expect(move(member, quest, carroll, undefined)).resolves.toBe(
            "saved",
          );
        },
      ),
    ).resolves.toBe(true);
    expect(authorsOf(await zoteroListOf(owner, quest))).toStrictEqual([
      "Austen",
      "Brontë",
      "Carroll",
    ]);
    await expect(move(member, quest, bronte, carroll)).resolves.toBe(
      "unchanged",
    );

    const outsiders = [invitee, removed, stranger];

    await expect(
      Promise.all(
        outsiders.map(async (outsider) => ({
          list: await readZoteroList(outsider.id, quest.questId, quest.listId),
          move: await move(outsider, quest, carroll, austen),
        })),
      ),
    ).resolves.toStrictEqual(
      outsiders.map(() => ({ list: undefined, move: "missing" })),
    );
    expect(authorsOf(await zoteroListOf(owner, quest))).toStrictEqual([
      "Austen",
      "Brontë",
      "Carroll",
    ]);
  });

  test("a reference of another list, or a move before one, is not found", async () => {
    const owner = await testUser();
    const quest = await zoteroQuest(owner, { items: THREE_BOOKS });
    const other = await zoteroQuest(owner, { items: THREE_BOOKS });
    const ours = await zoteroListOf(owner, quest);
    const theirs = await zoteroListOf(owner, other);

    await expect(
      move(owner, quest, idOf(theirs, "Carroll"), idOf(ours, "Austen")),
    ).resolves.toBe("missing");
    await expect(
      move(owner, quest, idOf(ours, "Carroll"), idOf(theirs, "Austen")),
    ).resolves.toBe("missing");
    expect(authorsOf(await zoteroListOf(owner, quest))).toStrictEqual([
      "Austen",
      "Brontë",
      "Carroll",
    ]);
  });
});

describe("use_case_sync_zotero_collection_list: the order a sync leaves", () => {
  test("a reordered list keeps its order, adding new works at the end in Works Cited order", async () => {
    const owner = await testUser();
    const quest = await zoteroQuest(owner, { items: THREE_BOOKS });
    const imported = await zoteroListOf(owner, quest);

    await expect(
      move(owner, quest, idOf(imported, "Carroll"), idOf(imported, "Austen")),
    ).resolves.toBe("saved");

    const [, , bronte] = quest.itemKeys;
    await editZoteroItem(
      fakeZoteroOrigin(),
      quest.account.zoteroUserId,
      bronte ?? "",
      { collections: [] },
    );
    await joins(quest, "Dickens, Charles");
    await joins(quest, "Defoe, Daniel");

    await sync(quest);

    expect(authorsOf(await zoteroListOf(owner, quest))).toStrictEqual([
      "Carroll",
      "Austen",
      "Defoe",
      "Dickens",
    ]);

    // The order stays in Project Buddy.
    const { zoteroUserId } = quest.account;

    await expect(
      zoteroTagWrites(fakeZoteroOrigin(), zoteroUserId),
    ).resolves.toStrictEqual([]);
    await expect(
      zoteroNoteWrites(fakeZoteroOrigin(), zoteroUserId),
    ).resolves.toStrictEqual([]);
  });

  test("a list nobody reordered keeps Works Cited order", async () => {
    const owner = await testUser();
    const quest = await zoteroQuest(owner, { items: THREE_BOOKS });
    await joins(quest, "Baum, L. Frank");

    await sync(quest);

    expect(authorsOf(await zoteroListOf(owner, quest))).toStrictEqual([
      "Austen",
      "Baum",
      "Brontë",
      "Carroll",
    ]);
  });
});
