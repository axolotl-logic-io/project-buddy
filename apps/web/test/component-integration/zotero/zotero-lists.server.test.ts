// Zotero Collection lists against the test database and the run's fake
// Zotero (test/support/zotero/fake-zotero.ts): connecting through OAuth,
// importing a collection, syncing it, marking its references, changing its
// checkmark tag and recovering it, with who in a quest may do what.
import { describe, expect, test } from "vitest";
import type { User } from "@/accounts/users-store.ts";
import { GET as zoteroCallback } from "@/app/api/zotero/callback/route.ts";
import { citationMarker } from "@/essays/citation.ts";
import { readParagraphEditor, saveParagraph } from "@/essays/essay-store.ts";
import { readExperience } from "@/experience/experience-store.ts";
import { HTTP_STATUS } from "@/http-status.ts";
import { newPerformanceId } from "@/ids.ts";
import { LIST_ID, type ListId } from "@/lists/list.ts";
import { writeListContents } from "@/lists/list-item-store.ts";
import { readLists, saveList } from "@/lists/list-store.ts";
import { listQuickAddQuests } from "@/lists/quick-add-actions.ts";
import { startPerformance } from "@/performances/performance-store.ts";
import { plainText } from "@/zotero/works-cited.ts";
import type { ZoteroReferenceId } from "@/zotero/zotero.ts";
import {
  createZoteroListAction,
  saveZoteroListSettingsAction,
} from "@/zotero/zotero-actions.ts";
import {
  beginZoteroConnection,
  disconnectZotero,
  readZoteroSetup,
} from "@/zotero/zotero-connection.ts";
import {
  readZoteroConnection,
  readZoteroKey,
} from "@/zotero/zotero-connection-store.ts";
import {
  discardZoteroChanges,
  markZoteroReference,
  readZoteroList,
  removeZoteroList,
  saveZoteroListSettings,
  type ZoteroList,
} from "@/zotero/zotero-list-store.ts";
import {
  importZoteroCollection,
  syncZoteroList,
} from "@/zotero/zotero-sync.ts";
import {
  addInvitee,
  addMember,
  addRemovedMember,
} from "../../support/quests/quest-members-test-kit.ts";
import { requireTestCondition } from "../../support/test-condition.ts";
import { testUser } from "../../support/test-database/user-test-kit.ts";
import {
  addZoteroCollection,
  addZoteroItem,
  answerZoteroAuthorization,
  deleteZoteroCollection,
  editZoteroItem,
  failZoteroAfter,
  holdZoteroItems,
  interfereWithZoteroItem,
  recoverZotero,
  releaseZoteroItems,
  renameZoteroCollection,
  revokeZoteroKey,
  zoteroItemNow,
  zoteroItemsHeld,
  zoteroKeyLive,
  zoteroTagWrites,
} from "../../support/zotero/fake-zotero-kit.ts";
import {
  bookBib,
  connectZotero,
  fakeZoteroOrigin,
  type ZoteroQuest,
  zoteroAccount,
  zoteroListOf,
  zoteroQuest,
} from "../../support/zotero/zotero-test-kit.ts";
import { writeExpiresRead } from "../test-database/read-cache-test-kit.ts";
import {
  requestWithSession,
  signIn,
} from "../test-database/session-test-kit.ts";

const SITE = "http://localhost:3494";
const READ = "read";
const ITEM_PAGE = /\/items\/[A-Z0-9]{8}$/u;

function entriesOf(zotero: ZoteroList): string[] {
  return zotero.references.map(({ entry }) => plainText(entry));
}

// The reference whose entry starts with author.
function referenceBy(
  zotero: ZoteroList,
  author: string,
): ZoteroList["references"][number] {
  const reference = zotero.references.find(({ entry }) =>
    plainText(entry).startsWith(author),
  );
  if (reference === undefined) {
    throw new Error(`No reference by ${author}`);
  }
  return reference;
}

async function citedParagraph(
  { owner, questId }: ZoteroQuest,
  references: readonly {
    readonly id: ZoteroReferenceId;
    readonly ownText: string | null;
  }[],
): Promise<() => ReturnType<typeof readParagraphEditor>> {
  const essay = await saveList(owner.id, questId, {
    type: "essay",
    name: "Floods and memory",
  });
  requireTestCondition(
    typeof essay === "object" && "id" in essay,
    "Essay was not created",
  );
  const address = { questId, essayId: essay.id };
  const citations = references.map(({ id, ownText }) => ({
    id: crypto.randomUUID(),
    referenceId: id,
    ownText,
  }));
  const result = await saveParagraph(owner.id, address, {
    text: `Water rose. ${citations.map(({ id }) => citationMarker(id)).join(" ")}`,
    citations,
  });
  requireTestCondition(
    result.kind === "saved" && result.current !== undefined,
    "Paragraph was not saved",
  );
  const { id: paragraphId } = result.current;
  return () => readParagraphEditor(owner.id, address, { id: paragraphId });
}

function mark(
  user: User,
  quest: ZoteroQuest,
  referenceId: ZoteroReferenceId,
  checked: boolean,
): Promise<"saved" | "missing" | "closed"> {
  return markZoteroReference(
    user.id,
    { questId: quest.questId, listId: quest.listId, referenceId },
    checked,
  );
}

function sync(
  quest: ZoteroQuest,
  now?: () => Date,
): ReturnType<typeof syncZoteroList> {
  return syncZoteroList(quest.owner.id, quest.questId, quest.listId, now);
}

// The tags of the item as the fake Zotero holds it.
async function tagsOf(quest: ZoteroQuest, itemKey: string): Promise<string[]> {
  const item = await zoteroItemNow(
    fakeZoteroOrigin(),
    quest.account.zoteroUserId,
    itemKey,
  );
  return (item?.tags ?? []).map(({ tag }) => tag);
}

const THREE_BOOKS = [
  { bib: bookBib("Zola, Émile", "Germinal") },
  { bib: bookBib("Austen, Jane", "Emma"), citation: "(Austen)" },
  { bib: bookBib("Morrison, Toni", "Beloved") },
];

describe("Zotero Collection list access", () => {
  test("the quest's members share marks; only the owner configures and syncs", async () => {
    expect.hasAssertions();

    const [owner, member, invitee, removed, stranger] = await Promise.all([
      testUser(),
      testUser(),
      testUser(),
      testUser(),
      testUser(),
    ]);
    const quest = await zoteroQuest(owner, { items: THREE_BOOKS, tag: READ });
    await addMember(owner, quest.questId, member);
    await addInvitee(owner, quest.questId, invitee);
    await addRemovedMember(owner, quest.questId, removed);
    const where = { questId: quest.questId, listId: quest.listId };
    const emma = referenceBy(await zoteroListOf(owner, quest), "Austen");

    await expect(
      writeExpiresRead(
        () => zoteroListOf(owner, quest),
        async () => {
          await expect(mark(member, quest, emma.id, true)).resolves.toBe(
            "saved",
          );
        },
      ),
    ).resolves.toBe(true);

    const seen = await zoteroListOf(owner, quest);

    expect(referenceBy(seen, "Austen").pending).toBe(true);
    expect(
      referenceBy(await zoteroListOf(member, quest), "Austen").pending,
    ).toBe(true);

    const outsiders = [invitee, removed, stranger];

    await expect(
      Promise.all(
        outsiders.map(async (outsider) => ({
          list: await readZoteroList(outsider.id, quest.questId, quest.listId),
          mark: await mark(outsider, quest, emma.id, false),
        })),
      ),
    ).resolves.toStrictEqual(
      outsiders.map(() => ({ list: undefined, mark: "missing" })),
    );

    // A member may mark but not sync, set up, discard or remove the list.
    const others = [member, ...outsiders];

    await expect(
      Promise.all(
        others.map(async (user) => ({
          sync: await syncZoteroList(user.id, quest.questId, quest.listId),
          settings: await saveZoteroListSettings(user.id, where, {
            name: "Taken",
            checkmarkTag: undefined,
          }),
          discard: await discardZoteroChanges(
            user.id,
            quest.questId,
            quest.listId,
          ),
          remove: await removeZoteroList(user.id, quest.questId, quest.listId),
          import: await importZoteroCollection(user.id, quest.questId, {
            collectionKey: quest.collectionKey,
            checkmarkTag: undefined,
          }),
        })),
      ),
    ).resolves.toStrictEqual(
      others.map(() => ({
        sync: "missing",
        settings: "missing",
        discard: false,
        remove: false,
        // None of them connected Zotero.
        import: "access-ended",
      })),
    );
    await expect(
      zoteroTagWrites(fakeZoteroOrigin(), quest.account.zoteroUserId),
    ).resolves.toStrictEqual([]);
    expect((await zoteroListOf(owner, quest)).pending).toBe(1);

    // A member's own Zotero connection imports nothing into the quest.
    const theirs = await zoteroAccount();
    await connectZotero(member, theirs, false);

    expect((await readZoteroKey(member.id))?.zoteroUserId).toBe(
      theirs.zoteroUserId,
    );
    await expect(
      importZoteroCollection(member.id, quest.questId, {
        collectionKey: await addZoteroCollection(
          fakeZoteroOrigin(),
          theirs.zoteroUserId,
          "Mine",
        ),
        checkmarkTag: undefined,
      }),
    ).resolves.toBe("missing");
  });
});

describe("use_case_sync_zotero_collection_list", () => {
  test("a sync keeps the list name when the collection's new name is taken", async () => {
    const owner = await testUser();
    const quest = await zoteroQuest(owner, { items: [] });
    await renameZoteroCollection(
      fakeZoteroOrigin(),
      quest.account.zoteroUserId,
      quest.collectionKey,
      "Tasks",
    );

    await expect(sync(quest)).resolves.toBe("synced");

    const list = await zoteroListOf(owner, quest);

    expect(list.collectionName).toBe("Tasks");
    expect(list.list.name).toBe("Reading");
  });

  test("a sync picks up additions, edits, removals and renames", async () => {
    expect.hasAssertions();

    const owner = await testUser();
    const importedAt = new Date("2026-11-20T09:00:00Z");
    const syncedAt = new Date("2026-11-20T10:00:00Z");
    const quest = await zoteroQuest(owner, {
      items: THREE_BOOKS,
      now: () => importedAt,
    });
    const origin = fakeZoteroOrigin();
    const { zoteroUserId } = quest.account;
    const [zola, austen, morrison] = quest.itemKeys;
    const before = await zoteroListOf(owner, quest);

    expect(before.syncedAt).toStrictEqual(importedAt);

    const emma = referenceBy(before, "Austen");
    const beloved = referenceBy(before, "Morrison");
    const readEssay = await citedParagraph(quest, [
      { id: emma.id, ownText: null },
      { id: emma.id, ownText: "Austen 112" },
      { id: beloved.id, ownText: "Morrison 12" },
    ]);

    expect((await readEssay())?.current?.citations).toStrictEqual(
      expect.arrayContaining([
        expect.objectContaining({ text: "Austen", referenceId: emma.id }),
        expect.objectContaining({
          text: "Morrison 12",
          referenceId: beloved.id,
        }),
      ]),
    );

    await addZoteroItem(origin, zoteroUserId, {
      collections: [quest.collectionKey],
      bib: bookBib("Baldwin, James", "Giovanni's Room"),
    });
    // Two distinct items with the same citation each appear.
    await addZoteroItem(origin, zoteroUserId, {
      collections: [quest.collectionKey],
      bib: bookBib("Baldwin, James", "Giovanni's Room"),
    });
    await editZoteroItem(origin, zoteroUserId, austen ?? "", {
      bib: bookBib("Austen, Jane", "Emma: A Novel"),
      citation: "(<i>Emma</i> &amp; Austen (ed.))",
    });
    await editZoteroItem(origin, zoteroUserId, morrison ?? "", {
      collections: [],
    });
    await renameZoteroCollection(
      origin,
      zoteroUserId,
      quest.collectionKey,
      "Reading list",
    );

    await expect(
      writeExpiresRead(readEssay, async () => {
        await expect(sync(quest, () => syncedAt)).resolves.toBe("synced");
      }),
    ).resolves.toBe(true);

    const essay = await readEssay();
    const refreshed = "Emma & Austen (ed.)";

    expect(
      essay?.collections.flatMap(({ references }) => references),
    ).toContainEqual(
      expect.objectContaining({ id: emma.id, defaultText: refreshed }),
    );
    expect(essay?.current?.citations).toStrictEqual(
      expect.arrayContaining([
        expect.objectContaining({
          text: refreshed,
          defaultText: refreshed,
          referenceId: emma.id,
        }),
        expect.objectContaining({
          text: "Austen 112",
          defaultText: refreshed,
          referenceId: emma.id,
        }),
        expect.objectContaining({
          text: "Morrison 12",
          entry: beloved.entry,
          referenceId: null,
        }),
      ]),
    );

    const after = await zoteroListOf(owner, quest);

    expect(entriesOf(after)).toStrictEqual([
      "Austen, Jane. Emma: A Novel. Example Press, 2020.",
      "Baldwin, James. Giovanni's Room. Example Press, 2020.",
      "Baldwin, James. Giovanni's Room. Example Press, 2020.",
      "Zola, Émile. Germinal. Example Press, 2020.",
    ]);
    // The retitled work keeps its identity.
    expect(referenceBy(after, "Austen").id).toBe(emma.id);
    expect(new Set(after.references.map(({ id }) => id)).size).toBe(
      after.references.length,
    );
    expect(after.list.name).toBe("Reading list");
    expect(after.collectionName).toBe("Reading list");
    expect(after.lastSync).toMatchObject({
      kind: "synced",
      sent: 0,
      skipped: [],
      waiting: 0,
    });
    expect(after.syncedAt).toStrictEqual(syncedAt);
    expect(zola).toBeDefined();

    // A custom name stays through later renames.
    await expect(
      saveZoteroListSettings(
        owner.id,
        { questId: quest.questId, listId: quest.listId },
        { name: "Thesis sources", checkmarkTag: undefined },
      ),
    ).resolves.toBe("saved");

    await renameZoteroCollection(
      origin,
      zoteroUserId,
      quest.collectionKey,
      "Old reading",
    );

    await expect(sync(quest)).resolves.toBe("synced");

    const renamed = await zoteroListOf(owner, quest);

    expect(renamed.list.name).toBe("Thesis sources");
    expect(renamed.collectionName).toBe("Old reading");
  });

  test("sends pending checkmarks on Sync and keeps the reference's other tags", async () => {
    const owner = await testUser();
    const quest = await zoteroQuest(owner, {
      items: [
        {
          bib: bookBib("Austen, Jane", "Emma"),
          tags: [{ tag: "novel" }, { tag: "auto", type: 1 }],
        },
        { bib: bookBib("Zola, Émile", "Germinal"), tags: [{ tag: READ }] },
      ],
      tag: READ,
    });
    const [austen, zola] = quest.itemKeys;
    const zotero = await zoteroListOf(owner, quest);

    await expect(
      mark(owner, quest, referenceBy(zotero, "Austen").id, true),
    ).resolves.toBe("saved");
    await expect(
      mark(owner, quest, referenceBy(zotero, "Zola").id, false),
    ).resolves.toBe("saved");
    expect((await zoteroListOf(owner, quest)).pending).toBe(2);

    await expect(sync(quest)).resolves.toBe("synced");
    await expect(tagsOf(quest, austen ?? "")).resolves.toStrictEqual([
      "novel",
      "auto",
      READ,
    ]);
    await expect(tagsOf(quest, zola ?? "")).resolves.toStrictEqual([]);

    const item = await zoteroItemNow(
      fakeZoteroOrigin(),
      quest.account.zoteroUserId,
      austen ?? "",
    );

    expect(item?.title).toBe("A work");

    const after = await zoteroListOf(owner, quest);

    expect(after.pending).toBe(0);
    expect(after.references.map(({ checked }) => checked)).toStrictEqual([
      true,
      false,
    ]);
    expect(after.lastSync).toMatchObject({ kind: "synced", sent: 2 });
  });

  test("a concurrent Zotero edit is read again before the change is retried", async () => {
    const owner = await testUser();
    const quest = await zoteroQuest(owner, {
      items: [{ bib: bookBib("Austen, Jane", "Emma") }],
      tag: READ,
    });
    const [austen = ""] = quest.itemKeys;
    const zotero = await zoteroListOf(owner, quest);
    await mark(owner, quest, referenceBy(zotero, "Austen").id, true);
    await interfereWithZoteroItem(
      fakeZoteroOrigin(),
      quest.account.zoteroUserId,
      austen,
      { tags: [{ tag: "added in Zotero" }] },
    );

    await expect(sync(quest)).resolves.toBe("synced");
    await expect(tagsOf(quest, austen)).resolves.toStrictEqual([
      "added in Zotero",
      READ,
    ]);
    await expect(
      zoteroTagWrites(fakeZoteroOrigin(), quest.account.zoteroUserId),
    ).resolves.toStrictEqual([
      { itemKey: austen, tags: ["added in Zotero", READ] },
    ]);
  });

  test("an item that left the collection is skipped and left alone", async () => {
    const owner = await testUser();
    const quest = await zoteroQuest(owner, {
      items: [
        { bib: bookBib("Austen, Jane", "Emma") },
        { bib: bookBib("Zola, Émile", "Germinal") },
      ],
      tag: READ,
    });
    const [austen = ""] = quest.itemKeys;
    const zotero = await zoteroListOf(owner, quest);
    await mark(owner, quest, referenceBy(zotero, "Austen").id, true);
    await editZoteroItem(
      fakeZoteroOrigin(),
      quest.account.zoteroUserId,
      austen,
      {
        collections: [],
      },
    );

    await expect(sync(quest)).resolves.toBe("synced");
    await expect(tagsOf(quest, austen)).resolves.toStrictEqual([]);

    const after = await zoteroListOf(owner, quest);

    expect(entriesOf(after)).toStrictEqual([
      "Zola, Émile. Germinal. Example Press, 2020.",
    ]);
    expect(after.lastSync).toMatchObject({
      kind: "synced",
      sent: 0,
      skipped: [
        { key: austen, text: "Austen, Jane. Emma. Example Press, 2020." },
      ],
    });
  });

  test("marks made during a sync wait for the next sync when they differ", async () => {
    const [owner, member] = await Promise.all([testUser(), testUser()]);
    const quest = await zoteroQuest(owner, {
      items: [
        { bib: bookBib("Austen, Jane", "Emma") },
        { bib: bookBib("Morrison, Toni", "Beloved") },
        { bib: bookBib("Zola, Émile", "Germinal") },
      ],
      tag: READ,
    });
    await addMember(owner, quest.questId, member);
    const origin = fakeZoteroOrigin();
    const { zoteroUserId } = quest.account;
    const [, morrison = ""] = quest.itemKeys;
    const zotero = await zoteroListOf(owner, quest);
    const austen = referenceBy(zotero, "Austen");
    const beloved = referenceBy(zotero, "Morrison");
    const zola = referenceBy(zotero, "Zola");
    await mark(owner, quest, austen.id, true);
    // Someone tags Beloved in Zotero, which this sync reads.
    await editZoteroItem(origin, zoteroUserId, morrison, {
      tags: [{ tag: READ }],
    });

    await holdZoteroItems(origin, zoteroUserId);
    const running = sync(quest);
    await zoteroItemsHeld(origin, zoteroUserId);

    await expect(sync(quest)).resolves.toBe("already-syncing");
    await expect(mark(member, quest, austen.id, false)).resolves.toBe("saved");
    await expect(mark(member, quest, beloved.id, true)).resolves.toBe("saved");
    await expect(mark(member, quest, zola.id, true)).resolves.toBe("saved");

    await releaseZoteroItems(origin, zoteroUserId);

    await expect(running).resolves.toBe("synced");

    const after = await zoteroListOf(owner, quest);

    // The sync sent Emma's checkmark; the member's later uncheck waits.
    expect(referenceBy(after, "Austen")).toMatchObject({
      checked: true,
      pending: false,
    });
    // Beloved is checked in Zotero now, as the member's mark asked.
    expect(referenceBy(after, "Morrison")).toMatchObject({
      checked: true,
      pending: undefined,
    });
    expect(referenceBy(after, "Zola")).toMatchObject({
      checked: false,
      pending: true,
    });
    expect(after.lastSync).toMatchObject({
      kind: "synced",
      sent: 1,
      waiting: 2,
    });
    expect(after.pending).toBe(2);
  });

  test("a failed sync keeps the references and tells sent from waiting", async () => {
    const owner = await testUser();
    const quest = await zoteroQuest(owner, {
      items: [
        { bib: bookBib("Austen, Jane", "Emma") },
        { bib: bookBib("Zola, Émile", "Germinal") },
      ],
      tag: READ,
    });
    const origin = fakeZoteroOrigin();
    const { zoteroUserId } = quest.account;
    const zotero = await zoteroListOf(owner, quest);
    await mark(owner, quest, referenceBy(zotero, "Austen").id, true);
    await mark(owner, quest, referenceBy(zotero, "Zola").id, true);
    await addZoteroItem(origin, zoteroUserId, {
      collections: [quest.collectionKey],
      bib: bookBib("Baldwin, James", "Giovanni's Room"),
    });
    await failZoteroAfter(origin, zoteroUserId, 1);

    await expect(sync(quest)).resolves.toBe("zotero-unavailable");

    const failed = await zoteroListOf(owner, quest);

    expect(entriesOf(failed)).toStrictEqual(entriesOf(zotero));
    expect(failed.syncedAt).toStrictEqual(zotero.syncedAt);
    expect(failed.lastSync).toMatchObject({
      kind: "failed",
      problem: "zotero-unavailable",
      sent: 1,
      waiting: 1,
    });
    expect(referenceBy(failed, "Austen")).toMatchObject({
      checked: true,
      pending: undefined,
    });
    expect(referenceBy(failed, "Zola").pending).toBe(true);
    expect(failed.unavailable).toBeUndefined();
    expect(failed.markable).toBe(true);

    // Sync again sends the rest once Zotero answers.
    await recoverZotero(origin, zoteroUserId);

    await expect(sync(quest)).resolves.toBe("synced");

    const after = await zoteroListOf(owner, quest);

    expect(after.pending).toBe(0);
    expect(after.references).toHaveLength(zotero.references.length + 1);
    expect(after.lastSync).toMatchObject({ kind: "synced", sent: 1 });
  });

  test("a sync with waiting changes needs write access", async () => {
    const owner = await testUser();
    const quest = await zoteroQuest(owner, {
      items: [{ bib: bookBib("Austen, Jane", "Emma") }],
      tag: READ,
    });
    const zotero = await zoteroListOf(owner, quest);
    await mark(owner, quest, referenceBy(zotero, "Austen").id, true);
    await connectZotero(owner, quest.account, false);

    await expect(sync(quest)).resolves.toBe("no-write-access");

    const after = await zoteroListOf(owner, quest);

    expect(after.pending).toBe(1);
    expect(after.lastSync).toMatchObject({
      kind: "failed",
      problem: "no-write-access",
    });
  });
});

describe("use_case_check_zotero_reference", () => {
  test("the last mark wins, and marking back clears the change", async () => {
    const [owner, member] = await Promise.all([testUser(), testUser()]);
    const quest = await zoteroQuest(owner, {
      items: [{ bib: bookBib("Austen, Jane", "Emma") }],
      tag: READ,
    });
    await addMember(owner, quest.questId, member);
    const { id } = referenceBy(await zoteroListOf(owner, quest), "Austen");
    const { experience } = await readExperience(owner.id);

    await mark(owner, quest, id, true);
    await mark(member, quest, id, false);

    expect(
      referenceBy(await zoteroListOf(owner, quest), "Austen"),
    ).toMatchObject({ checked: false, pending: undefined });

    await mark(member, quest, id, true);

    expect(
      referenceBy(await zoteroListOf(member, quest), "Austen").pending,
    ).toBe(true);
    expect((await readExperience(owner.id)).experience).toBe(experience);
    expect((await readExperience(member.id)).experience).toBe(0);
    await expect(
      zoteroTagWrites(fakeZoteroOrigin(), quest.account.zoteroUserId),
    ).resolves.toStrictEqual([]);
  });

  test("lists that share a tag each apply their own changes", async () => {
    const owner = await testUser();
    const quest = await zoteroQuest(owner, {
      items: [{ bib: bookBib("Austen, Jane", "Emma"), tags: [{ tag: READ }] }],
      tag: READ,
    });
    const origin = fakeZoteroOrigin();
    const { zoteroUserId } = quest.account;
    const [austen = ""] = quest.itemKeys;
    // The same item, untagged by now, in a second list with the same tag.
    const other = await addZoteroCollection(origin, zoteroUserId, "Novels");
    await editZoteroItem(origin, zoteroUserId, austen, {
      collections: [quest.collectionKey, other],
      tags: [],
    });
    const second: ZoteroQuest = {
      ...quest,
      listId: listIdOf(
        await importZoteroCollection(owner.id, quest.questId, {
          collectionKey: other,
          checkmarkTag: READ,
        }),
      ),
    };
    const first = referenceBy(await zoteroListOf(owner, quest), "Austen");
    const twin = referenceBy(await zoteroListOf(owner, second), "Austen");

    expect([first.checked, twin.checked]).toStrictEqual([true, false]);

    // Opposing changes: each sync applies its own list's, and the latest
    // one sets the tag.
    await mark(owner, quest, first.id, false);
    await mark(owner, second, twin.id, true);

    await expect(sync(second)).resolves.toBe("synced");
    await expect(tagsOf(quest, austen)).resolves.toStrictEqual([READ]);
    await expect(sync(quest)).resolves.toBe("synced");
    await expect(tagsOf(quest, austen)).resolves.toStrictEqual([]);

    // The list with no change waiting picks up the tag on its next sync.
    expect(
      referenceBy(await zoteroListOf(owner, second), "Austen").checked,
    ).toBe(true);
    await expect(sync(second)).resolves.toBe("synced");
    expect(
      referenceBy(await zoteroListOf(owner, second), "Austen"),
    ).toMatchObject({ checked: false, pending: undefined });
  });
});

function listIdOf(imported: unknown): ListId {
  const { data } = LIST_ID.safeParse(imported);
  if (data === undefined) {
    throw new Error(`Importing answered ${JSON.stringify(imported)}`);
  }
  return data;
}

describe("Zotero Collection list names", () => {
  test("an import refuses a name that is already in use", async () => {
    const owner = await testUser();
    const quest = await zoteroQuest(owner, { items: [] });
    const collectionKey = await addZoteroCollection(
      fakeZoteroOrigin(),
      quest.account.zoteroUserId,
      "tasks",
    );
    await signIn(owner);
    const form = new FormData();
    form.set("questId", quest.questId);
    form.set("collectionKey", collectionKey);

    await expect(createZoteroListAction({}, form)).resolves.toMatchObject({
      draft: { collectionKey },
      error: "Thesis already has a scroll named Tasks.",
    });
    expect(
      (await readLists(owner.id, quest.questId)).map(({ name }) => name),
    ).toStrictEqual(["Tasks", "Ideas", "Reading"]);
  });

  test("a rename refuses a name that is already in use", async () => {
    const owner = await testUser();
    const quest = await zoteroQuest(owner, { items: [] });
    await signIn(owner);
    const form = new FormData();
    form.set("questId", quest.questId);
    form.set("listId", quest.listId);
    form.set("name", "  tasks  ");

    await expect(saveZoteroListSettingsAction({}, form)).resolves.toMatchObject(
      {
        draft: { name: "  tasks  " },
        error: "Thesis already has a scroll named Tasks.",
      },
    );
    expect((await zoteroListOf(owner, quest)).list.name).toBe("Reading");
  });
});

describe("use_case_change_zotero_checkmark_tag", () => {
  test("accepts a checkmark tag named invalid and reads its checkmarks after Sync", async () => {
    const owner = await testUser();
    const quest = await zoteroQuest(owner, {
      items: [
        { bib: bookBib("Austen, Jane", "Emma"), tags: [{ tag: "invalid" }] },
      ],
      tag: READ,
    });
    await signIn(owner);
    const form = new FormData();
    form.set("questId", quest.questId);
    form.set("listId", quest.listId);
    form.set("name", "Reading");
    form.set("checkable", "on");
    form.set("tag", "invalid");

    await saveZoteroListSettingsAction({}, form);

    expect((await zoteroListOf(owner, quest)).checkmarkTag).toBe("invalid");
    await expect(sync(quest)).resolves.toBe("synced");
    expect(
      referenceBy(await zoteroListOf(owner, quest), "Austen").checked,
    ).toBe(true);
  });

  test("changing the tag waits for pending changes and leaves Zotero alone", async () => {
    const owner = await testUser();
    const quest = await zoteroQuest(owner, {
      items: [
        { bib: bookBib("Austen, Jane", "Emma"), tags: [{ tag: READ }] },
        { bib: bookBib("Zola, Émile", "Germinal"), tags: [{ tag: "cited" }] },
      ],
      tag: READ,
    });
    const where = { questId: quest.questId, listId: quest.listId };
    const zotero = await zoteroListOf(owner, quest);
    await mark(owner, quest, referenceBy(zotero, "Zola").id, true);

    await expect(
      saveZoteroListSettings(owner.id, where, {
        name: "Reading",
        checkmarkTag: "cited",
      }),
    ).resolves.toBe("pending");
    await expect(
      discardZoteroChanges(owner.id, quest.questId, quest.listId),
    ).resolves.toBe(true);
    expect((await zoteroListOf(owner, quest)).pending).toBe(0);
    await expect(
      saveZoteroListSettings(owner.id, where, {
        name: "Reading",
        checkmarkTag: "cited",
      }),
    ).resolves.toBe("saved");

    // Until a sync reads the new tag, the list shows no checkmarks.
    const saved = await zoteroListOf(owner, quest);

    expect(saved).toMatchObject({
      checkmarkTag: "cited",
      checkmarksShown: false,
      markable: false,
    });
    await expect(
      mark(owner, quest, referenceBy(saved, "Zola").id, false),
    ).resolves.toBe("closed");
    await expect(
      zoteroTagWrites(fakeZoteroOrigin(), quest.account.zoteroUserId),
    ).resolves.toStrictEqual([]);
    await expect(sync(quest)).resolves.toBe("synced");

    const read = await zoteroListOf(owner, quest);

    expect(read.markable).toBe(true);
    expect(read.references.map(({ checked }) => checked)).toStrictEqual([
      false,
      true,
    ]);

    // Turning Checkable off removes the checkmarks.
    await expect(
      saveZoteroListSettings(owner.id, where, {
        name: "Reading",
        checkmarkTag: undefined,
      }),
    ).resolves.toBe("saved");
    await expect(zoteroListOf(owner, quest)).resolves.toMatchObject({
      checkmarkTag: undefined,
      checkmarksShown: false,
    });
    await expect(tagsOf(quest, quest.itemKeys[1] ?? "")).resolves.toStrictEqual(
      ["cited"],
    );

    // A tag needs a connection that may change the library.
    await connectZotero(owner, quest.account, false);

    await expect(
      saveZoteroListSettings(owner.id, where, {
        name: "Reading",
        checkmarkTag: READ,
      }),
    ).resolves.toBe("needs-write");
  });
});

describe("use_case_recover_zotero_collection_list", () => {
  test("a revoked key closes marks until the owner reconnects and syncs", async () => {
    const owner = await testUser();
    const quest = await zoteroQuest(owner, {
      items: [
        { bib: bookBib("Austen, Jane", "Emma") },
        { bib: bookBib("Zola, Émile", "Germinal") },
      ],
      tag: READ,
    });
    const zotero = await zoteroListOf(owner, quest);
    const emma = referenceBy(zotero, "Austen");
    await mark(owner, quest, emma.id, true);
    await revokeZoteroKey(fakeZoteroOrigin(), quest.apiKey);

    await expect(sync(quest)).resolves.toBe("access-ended");
    await expect(readZoteroConnection(owner.id)).resolves.toBeUndefined();

    const closed = await zoteroListOf(owner, quest);

    expect(closed).toMatchObject({
      unavailable: "access-ended",
      checkmarksShown: true,
      markable: false,
      pending: 1,
    });
    expect(entriesOf(closed)).toStrictEqual(entriesOf(zotero));
    await expect(
      mark(owner, quest, referenceBy(closed, "Zola").id, true),
    ).resolves.toBe("closed");

    await connectZotero(owner, quest.account, true);

    await expect(sync(quest)).resolves.toBe("synced");

    const restored = await zoteroListOf(owner, quest);

    expect(restored).toMatchObject({ unavailable: undefined, markable: true });
    expect(referenceBy(restored, "Austen").checked).toBe(true);
    await expect(
      mark(owner, quest, referenceBy(restored, "Zola").id, true),
    ).resolves.toBe("saved");
  });

  test("disconnecting, another account or a deleted collection make the list unavailable", async () => {
    expect.hasAssertions();

    const [owner, member] = await Promise.all([testUser(), testUser()]);
    const quest = await zoteroQuest(owner, {
      items: [{ bib: bookBib("Austen, Jane", "Emma") }],
      tag: READ,
    });
    const origin = fakeZoteroOrigin();
    const emma = referenceBy(await zoteroListOf(owner, quest), "Austen");
    const readEssay = await citedParagraph(quest, [
      { id: emma.id, ownText: "Austen 7" },
    ]);
    await mark(owner, quest, emma.id, true);
    await addMember(owner, quest.questId, member);

    await expect(
      writeExpiresRead(
        () => zoteroListOf(member, quest),
        () => disconnectZotero(owner.id),
      ),
    ).resolves.toBe(true);
    expect((await zoteroListOf(member, quest)).unavailable).toBe(
      "access-ended",
    );
    await expect(sync(quest)).resolves.toBe("access-ended");

    await connectZotero(owner, await zoteroAccount(), true);

    await expect(sync(quest)).resolves.toBe("other-account");
    expect((await zoteroListOf(owner, quest)).unavailable).toBe(
      "other-account",
    );

    await connectZotero(owner, quest.account, true);
    await deleteZoteroCollection(
      origin,
      quest.account.zoteroUserId,
      quest.collectionKey,
    );

    await expect(sync(quest)).resolves.toBe("collection-missing");

    const missing = await zoteroListOf(owner, quest);

    expect(missing).toMatchObject({
      unavailable: "collection-missing",
      pending: 1,
    });
    expect(entriesOf(missing)).toStrictEqual([
      "Austen, Jane. Emma. Example Press, 2020.",
    ]);

    // Removing the list drops its pending change and leaves Zotero alone.
    await expect(
      writeExpiresRead(readEssay, async () => {
        await expect(
          removeZoteroList(owner.id, quest.questId, quest.listId),
        ).resolves.toBe(true);
      }),
    ).resolves.toBe(true);

    const essay = await readEssay();

    expect(essay?.collections).toStrictEqual([]);
    expect(essay?.current?.citations).toMatchObject([
      { referenceId: null, text: "Austen 7", entry: emma.entry },
    ]);
    expect(
      (await readLists(owner.id, quest.questId)).map(({ id }) => id),
    ).not.toContain(quest.listId);
    await expect(
      zoteroTagWrites(origin, quest.account.zoteroUserId),
    ).resolves.toStrictEqual([]);
    await expect(tagsOf(quest, quest.itemKeys[0] ?? "")).resolves.toStrictEqual(
      [],
    );
  });
});

describe("Zotero Collection lists", () => {
  test("use_case_connect_zotero", async () => {
    const owner = await testUser();
    const account = await zoteroAccount();
    const origin = fakeZoteroOrigin();

    await expect(readZoteroSetup(owner.id)).resolves.toStrictEqual({
      kind: "not-connected",
    });

    // Declining on Zotero's page returns to setup, which offers Connect again.
    const started = await beginZoteroConnection(owner.id, {
      origin: SITE,
      returnTo: "/quests/a-quest?section=zotero",
      write: false,
    });
    requireTestCondition(started.kind === "authorize", started.kind);
    const declined = await answerZoteroAuthorization(
      started.url,
      account.username,
      "deny",
    );

    expect(declined.origin + declined.pathname).toBe(
      `${SITE}/api/zotero/callback`,
    );

    await signIn(owner);
    const back = await zoteroCallback(requestWithSession(declined.toString()));

    expect(back.status).toBe(HTTP_STATUS.seeOther);

    const returned = new URL(back.headers.get("location") ?? "");

    expect(returned.pathname).toBe("/quests/a-quest");
    expect(returned.searchParams.get("section")).toBe("zotero");
    expect(returned.searchParams.get("zotero")).toBe("failed");
    await expect(readZoteroConnection(owner.id)).resolves.toBeUndefined();

    // Accepting connects the account and lists its collections, nested.
    const first = await connectZotero(owner, account, false);

    await expect(readZoteroConnection(owner.id)).resolves.toStrictEqual({
      username: account.username,
      writeAccess: false,
    });

    const parent = await addZoteroCollection(
      origin,
      account.zoteroUserId,
      "Sources",
    );
    await addZoteroCollection(origin, account.zoteroUserId, "Primary", parent);
    await addZoteroCollection(origin, account.zoteroUserId, "Articles");

    await expect(readZoteroSetup(owner.id)).resolves.toMatchObject({
      kind: "connected",
      connection: { username: account.username, writeAccess: false },
      collections: [
        { name: "Articles", children: [] },
        { name: "Sources", children: [{ name: "Primary", children: [] }] },
      ],
    });

    // Connecting again for write access revokes the earlier key at Zotero.
    const second = await connectZotero(owner, account, true);

    await expect(zoteroKeyLive(origin, first)).resolves.toBe(false);
    await expect(readZoteroConnection(owner.id)).resolves.toMatchObject({
      writeAccess: true,
    });

    // Disconnecting revokes the key too.
    await disconnectZotero(owner.id);

    await expect(zoteroKeyLive(origin, second)).resolves.toBe(false);
    await expect(readZoteroSetup(owner.id)).resolves.toStrictEqual({
      kind: "not-connected",
    });
  });

  test("the Zotero callback sends a signed-out visitor to sign in", async () => {
    const response = await zoteroCallback(
      new Request("http://localhost/api/zotero/callback?oauth_token=abc"),
    );

    expect(response.status).toBe(HTTP_STATUS.seeOther);
    expect(new URL(response.headers.get("location") ?? "").pathname).toBe(
      "/login",
    );
  });

  test("use_case_create_zotero_collection_list", async () => {
    const owner = await testUser();
    const quest = await zoteroQuest(owner, {
      items: [
        ...THREE_BOOKS,
        { bib: "A note", itemType: "note" },
        { bib: "An attachment", itemType: "attachment" },
      ],
    });
    const zotero = await zoteroListOf(owner, quest);

    expect(zotero.list).toMatchObject({
      name: "Reading",
      type: "zotero-collection",
    });
    // One entry per bibliographic item, in Works Cited order, with italics.
    expect(entriesOf(zotero)).toStrictEqual([
      "Austen, Jane. Emma. Example Press, 2020.",
      "Morrison, Toni. Beloved. Example Press, 2020.",
      "Zola, Émile. Germinal. Example Press, 2020.",
    ]);
    expect(zotero.references[0]?.entry).toContainEqual({
      text: "Emma",
      italic: true,
    });
    expect(zotero.references[0]?.href).toMatch(ITEM_PAGE);
    expect(zotero).toMatchObject({
      checkmarkTag: undefined,
      checkmarksShown: false,
      markable: false,
      pending: 0,
      unavailable: undefined,
    });

    const lists = await readLists(owner.id, quest.questId);

    expect(lists.at(-1)?.id).toBe(quest.listId);

    // The list takes no list items, Quick Add or performances.
    expect(
      (
        await writeListContents(owner.id, quest.questId, quest.listId, {
          kind: "add",
          text: "A new task",
        })
      ).result,
    ).toBe("missing");

    await signIn(owner);
    const [target] = (await listQuickAddQuests()).filter(
      ({ id }) => id === quest.questId,
    );

    expect(target?.lists.map(({ id }) => id)).not.toContain(quest.listId);
    await expect(
      startPerformance(owner.id, quest.questId, {
        id: newPerformanceId(),
        listId: quest.listId,
        riteId: "capture",
      }),
    ).resolves.toBeUndefined();

    // An empty collection makes an empty list; a subcollection its own list.
    const origin = fakeZoteroOrigin();
    const { zoteroUserId } = quest.account;
    const empty = await addZoteroCollection(origin, zoteroUserId, "Later");
    const nested = await addZoteroCollection(
      origin,
      zoteroUserId,
      "Chapter 1",
      quest.collectionKey,
    );
    await addZoteroItem(origin, zoteroUserId, {
      collections: [nested],
      bib: bookBib("Baldwin, James", "Giovanni's Room"),
    });
    const emptyList = LIST_ID.parse(
      await importZoteroCollection(owner.id, quest.questId, {
        collectionKey: empty,
        checkmarkTag: undefined,
      }),
    );
    const nestedList = LIST_ID.parse(
      await importZoteroCollection(owner.id, quest.questId, {
        collectionKey: nested,
        checkmarkTag: undefined,
      }),
    );
    const [, , ...added] = await readLists(owner.id, quest.questId);

    expect(added.map(({ name }) => name)).toStrictEqual([
      "Reading",
      "Later",
      "Chapter 1",
    ]);
    expect(
      entriesOf(
        await zoteroListOf(owner, {
          questId: quest.questId,
          listId: nestedList,
        }),
      ),
    ).toStrictEqual(["Baldwin, James. Giovanni's Room. Example Press, 2020."]);
    expect(
      (await zoteroListOf(owner, { questId: quest.questId, listId: emptyList }))
        .references,
    ).toStrictEqual([]);

    // A checkable list needs write access, and a missing collection fails.
    await connectZotero(owner, quest.account, false);

    await expect(
      importZoteroCollection(owner.id, quest.questId, {
        collectionKey: empty,
        checkmarkTag: READ,
      }),
    ).resolves.toBe("no-write-access");
    await expect(
      importZoteroCollection(owner.id, quest.questId, {
        collectionKey: "ZZZZZZZZ",
        checkmarkTag: undefined,
      }),
    ).resolves.toBe("collection-missing");
    await expect(readLists(owner.id, quest.questId)).resolves.toHaveLength(
      lists.length + 2,
    );
  });

  test("a checkable list reads Zotero's checkmarks when imported", async () => {
    const owner = await testUser();
    const quest = await zoteroQuest(owner, {
      items: [
        { bib: bookBib("Austen, Jane", "Emma"), tags: [{ tag: READ }] },
        { bib: bookBib("Zola, Émile", "Germinal"), tags: [{ tag: "novel" }] },
      ],
      tag: READ,
    });
    const zotero = await zoteroListOf(owner, quest);

    expect(zotero).toMatchObject({
      checkmarkTag: READ,
      checkmarksShown: true,
      markable: true,
    });
    expect(zotero.references.map(({ checked }) => checked)).toStrictEqual([
      true,
      false,
    ]);
  });
});
