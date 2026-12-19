// Notes on the references of Zotero Collection lists, against the test
// database and the run's fake Zotero (test/support/zotero/fake-zotero.ts):
// reading Zotero's child notes, writing notes here, and sending them with
// Sync, with who in a quest may do what.

import { eq } from "drizzle-orm";
import { describe, expect, test, vi } from "vitest";
import { getDb } from "@/server/infrastructure/db/client.ts";
import { users } from "@/server/infrastructure/db/tables/users.ts";
import { saveUserName } from "@/server/writes/accounts/users-store.ts";
import { removeFromGrimoire } from "@/server/writes/grimoires/membership-store.ts";
import {
  discardZoteroChanges,
  markZoteroReference,
  saveZoteroNote,
} from "@/server/writes/zotero/zotero-passage-store.ts";
import { syncZoteroPassage } from "@/server/writes/zotero/zotero-sync.ts";
import type { User } from "@/shared/contracts/accounts/user.ts";
import type {
  ZoteroPassage,
  ZoteroReference,
} from "@/shared/contracts/zotero/zotero-passage.ts";
import { plainText } from "@/shared/domain/zotero/works-cited.ts";
import type { ZoteroNoteId } from "@/shared/domain/zotero/zotero.ts";
import {
  addInvitee,
  addMember,
} from "../../support/grimoires/grimoire-members-test-kit.ts";
import { matching } from "../../support/matchers.mts";
import { requireTestCondition } from "../../support/test-condition.ts";
import { testUser } from "../../support/test-database/user-test-kit.ts";
import {
  addZoteroNote,
  editZoteroItem,
  editZoteroNote,
  failZoteroAfter,
  holdZoteroItems,
  interfereWithZoteroNote,
  recoverZotero,
  releaseZoteroItems,
  zoteroItemNow,
  zoteroItemsHeld,
  zoteroNoteWrites,
  zoteroTagWrites,
} from "../../support/zotero/fake-zotero-kit.ts";
import {
  bookBib,
  connectZotero,
  fakeZoteroOrigin,
  type ZoteroGrimoire,
  zoteroGrimoire,
  zoteroPassageOf,
} from "../../support/zotero/zotero-test-kit.ts";
import { writeExpiresRead } from "../test-database/read-cache-test-kit.ts";

const TWO_BOOKS = [
  { bib: bookBib("Austen, Jane", "Emma") },
  { bib: bookBib("Zola, Émile", "Germinal") },
];

// The reference whose entry starts with author.
function referenceBy(zotero: ZoteroPassage, author: string): ZoteroReference {
  const reference = zotero.references.find(({ entry }) =>
    plainText(entry).startsWith(author),
  );
  if (reference === undefined) {
    throw new Error(`No reference by ${author}`);
  }
  return reference;
}

// Saves user's note on the reference by author: a new one, or the note
// noteId when given.
async function writeNote(
  user: User,
  quest: ZoteroGrimoire,
  {
    author,
    noteId,
  }: { readonly author: string; readonly noteId?: ZoteroNoteId | undefined },
  text: string,
): ReturnType<typeof saveZoteroNote> {
  const reference = referenceBy(
    await zoteroPassageOf(quest.owner, quest),
    author,
  );
  return saveZoteroNote(
    user.id,
    {
      questId: quest.questId,
      listId: quest.listId,
      referenceId: reference.id,
      noteId,
    },
    text,
  );
}

function sync(quest: ZoteroGrimoire): ReturnType<typeof syncZoteroPassage> {
  return syncZoteroPassage(quest.owner.id, quest.questId, quest.listId);
}

// The notes on the reference by author, as the owner sees them.
async function notesOn(
  quest: ZoteroGrimoire,
  author: string,
): Promise<ZoteroReference["notes"]> {
  return referenceBy(await zoteroPassageOf(quest.owner, quest), author).notes;
}

async function named(user: User, name: string): Promise<void> {
  await getDb().update(users).set({ name }).where(eq(users.id, user.id));
}

function noteWrites(
  quest: ZoteroGrimoire,
): ReturnType<typeof zoteroNoteWrites> {
  return zoteroNoteWrites(fakeZoteroOrigin(), quest.account.zoteroUserId);
}

describe("use_case_note_zotero_reference", () => {
  test("a sync reads Zotero's notes, and members' notes wait for the next", async () => {
    const [owner, member, invitee] = await Promise.all([
      testUser(),
      testUser(),
      testUser(),
    ]);
    await Promise.all([named(owner, "Autumn"), named(member, "Rowan")]);
    const quest = await zoteroGrimoire(owner, {
      items: TWO_BOOKS,
      write: true,
    });
    await addMember(owner, quest.questId, member);
    await addInvitee(owner, quest.questId, invitee);
    const origin = fakeZoteroOrigin();
    const { zoteroUserId } = quest.account;
    const [austen = "", zola = ""] = quest.itemKeys;
    await addZoteroNote(
      origin,
      zoteroUserId,
      austen,
      [
        '<div data-schema-version="9">',
        "<p>Free indirect speech &amp; irony.</p><p>Chapter 3.</p>",
        "</div>",
      ].join(""),
    );
    await addZoteroNote(
      origin,
      zoteroUserId,
      zola,
      "<h1>Mining</h1><p>The <b>strike</b> scenes.</p>",
    );

    await expect(sync(quest)).resolves.toBe("synced");
    await expect(notesOn(quest, "Austen")).resolves.toStrictEqual([
      {
        id: matching.any(String),
        text: "Free indirect speech & irony.\nChapter 3.",
        waiting: false,
        editable: true,
        author: "Autumn",
      },
    ]);

    // A note with formatting reads as its text, to edit in Zotero.
    const [formatted] = await notesOn(quest, "Zola");

    expect(formatted).toMatchObject({
      text: "Mining\nThe strike scenes.",
      editable: false,
    });
    await expect(
      writeNote(
        owner,
        quest,
        { author: "Zola", noteId: formatted?.id },
        "Plain now",
      ),
    ).resolves.toBe("formatted");

    // A member adds a note; an invitee can't.
    await expect(
      writeNote(member, quest, { author: "Zola" }, "  Compare Hugo.  "),
    ).resolves.toBe("saved");
    await expect(
      writeNote(invitee, quest, { author: "Zola" }, "Not mine"),
    ).resolves.toBe("missing");

    const waiting = await zoteroPassageOf(member, quest);

    expect(waiting.pending).toBe(1);
    expect(referenceBy(waiting, "Zola").notes[1]).toMatchObject({
      text: "Compare Hugo.",
      waiting: true,
      editable: true,
      author: "Rowan",
    });
    // Nothing reaches Zotero before the owner syncs.
    await expect(noteWrites(quest)).resolves.toStrictEqual([]);

    await expect(sync(quest)).resolves.toBe("synced");

    const writes = await noteWrites(quest);

    expect(writes).toStrictEqual([
      expect.objectContaining({
        parentItem: zola,
        note: "<p>Compare Hugo.</p>",
      }),
    ]);

    const after = await zoteroPassageOf(owner, quest);

    expect(after.pending).toBe(0);
    expect(after.lastSync).toMatchObject({
      kind: "synced",
      sent: 0,
      notesSent: 1,
      waiting: 0,
    });
    expect(
      referenceBy(after, "Zola").notes.map(({ text }) => text),
    ).toStrictEqual(["Mining\nThe strike scenes.", "Compare Hugo."]);
    // The sent note keeps its writer.
    expect(referenceBy(after, "Zola").notes[1]).toMatchObject({
      waiting: false,
      author: "Rowan",
    });

    // A second sync sends nothing again.
    await expect(sync(quest)).resolves.toBe("synced");
    await expect(noteWrites(quest)).resolves.toHaveLength(writes.length);
  });

  test("an edit is sent over Zotero's, even when Zotero changed it first", async () => {
    const owner = await testUser();
    const quest = await zoteroGrimoire(owner, {
      items: TWO_BOOKS,
      write: true,
    });
    const origin = fakeZoteroOrigin();
    const { zoteroUserId } = quest.account;
    const [austen = ""] = quest.itemKeys;
    const noteKey = await addZoteroNote(
      origin,
      zoteroUserId,
      austen,
      "<p>First thoughts</p>",
    );
    await sync(quest);
    const [note] = await notesOn(quest, "Austen");

    await expect(
      writeNote(
        owner,
        quest,
        { author: "Austen", noteId: note?.id },
        "Second thoughts\n\n\nwith a gap",
      ),
    ).resolves.toBe("saved");

    await interfereWithZoteroNote(origin, zoteroUserId, noteKey, {
      note: "<p>Edited in Zotero</p>",
    });

    await expect(sync(quest)).resolves.toBe("synced");

    const now = await zoteroItemNow(origin, zoteroUserId, noteKey);

    expect(now).toMatchObject({
      note: "<p>Second thoughts</p><p></p><p>with a gap</p>",
    });
    await expect(notesOn(quest, "Austen")).resolves.toMatchObject([
      { id: note?.id, text: "Second thoughts\n\nwith a gap", waiting: false },
    ]);

    // Writing a note back to what Zotero has leaves nothing to send.
    await writeNote(
      owner,
      quest,
      { author: "Austen", noteId: note?.id },
      "Changed my mind",
    );

    expect((await zoteroPassageOf(owner, quest)).pending).toBe(1);

    await writeNote(
      owner,
      quest,
      { author: "Austen", noteId: note?.id },
      "Second thoughts\n\nwith a gap",
    );

    expect((await zoteroPassageOf(owner, quest)).pending).toBe(0);
  });

  test("a note added while Sync reads the collection waits for the next Sync", async () => {
    const owner = await testUser();
    const quest = await zoteroGrimoire(owner, {
      items: TWO_BOOKS,
      write: true,
    });
    const origin = fakeZoteroOrigin();
    const { zoteroUserId } = quest.account;

    await holdZoteroItems(origin, zoteroUserId);
    const running = sync(quest);
    await zoteroItemsHeld(origin, zoteroUserId);

    await expect(
      writeNote(owner, quest, { author: "Austen" }, "Added during Sync"),
    ).resolves.toBe("saved");

    await releaseZoteroItems(origin, zoteroUserId);

    await expect(running).resolves.toBe("synced");

    const after = await zoteroPassageOf(owner, quest);

    expect(referenceBy(after, "Austen").notes).toMatchObject([
      { text: "Added during Sync", waiting: true },
    ]);
    expect(after.pending).toBe(1);
    await expect(noteWrites(quest)).resolves.toStrictEqual([]);

    await expect(sync(quest)).resolves.toBe("synced");
    await expect(noteWrites(quest)).resolves.toMatchObject([
      { parentItem: quest.itemKeys[0], note: "<p>Added during Sync</p>" },
    ]);
  });

  test("changing a note back during Sync waits for the next Sync", async () => {
    const owner = await testUser();
    const quest = await zoteroGrimoire(owner, {
      items: TWO_BOOKS,
      write: true,
    });
    const origin = fakeZoteroOrigin();
    const { zoteroUserId } = quest.account;
    await writeNote(owner, quest, { author: "Austen" }, "Original");

    await expect(sync(quest)).resolves.toBe("synced");

    const [original] = await notesOn(quest, "Austen");
    requireTestCondition(
      original !== undefined,
      "The original note was synced",
    );
    const address = { author: "Austen", noteId: original.id };
    await writeNote(owner, quest, address, "First edit");

    await holdZoteroItems(origin, zoteroUserId);
    const running = sync(quest);
    await zoteroItemsHeld(origin, zoteroUserId);
    try {
      await expect(writeNote(owner, quest, address, "Original")).resolves.toBe(
        "saved",
      );
    } finally {
      await releaseZoteroItems(origin, zoteroUserId);
    }

    await expect(running).resolves.toBe("synced");
    await expect(notesOn(quest, "Austen")).resolves.toMatchObject([
      { id: original.id, text: "Original", waiting: true },
    ]);

    await expect(sync(quest)).resolves.toBe("synced");
    await expect(notesOn(quest, "Austen")).resolves.toMatchObject([
      { id: original.id, text: "Original", waiting: false },
    ]);

    const writes = await noteWrites(quest);

    expect(writes.map(({ note }) => note)).toStrictEqual([
      "<p>Original</p>",
      "<p>First edit</p>",
      "<p>Original</p>",
    ]);
    expect(new Set(writes.map(({ noteKey }) => noteKey)).size).toBe(1);
  });

  test("retry after a partial sync sends only the waiting note", async () => {
    const owner = await testUser();
    const quest = await zoteroGrimoire(owner, {
      items: TWO_BOOKS,
      write: true,
    });
    const origin = fakeZoteroOrigin();
    const { zoteroUserId } = quest.account;
    await writeNote(owner, quest, { author: "Austen" }, "Austen note");
    await writeNote(owner, quest, { author: "Zola" }, "Zola note");
    const before = await zoteroPassageOf(owner, quest);
    await failZoteroAfter(origin, zoteroUserId, 1);

    await expect(sync(quest)).resolves.toBe("zotero-unavailable");

    const failed = await zoteroPassageOf(owner, quest);
    const [sent] = await noteWrites(quest);

    expect(failed.lastSync).toMatchObject({
      kind: "failed",
      notesSent: 1,
      waiting: 1,
    });
    expect(failed.syncedAt).toStrictEqual(before.syncedAt);

    const notes = failed.references.flatMap((reference) => reference.notes);
    const confirmed = notes.find(({ waiting }) => !waiting);
    requireTestCondition(confirmed !== undefined, "One note was confirmed");

    expect(notes.map(({ waiting }) => waiting).sort()).toStrictEqual([
      false,
      true,
    ]);
    expect(sent?.note).toBe(`<p>${confirmed.text}</p>`);

    await recoverZotero(origin, zoteroUserId);

    await expect(sync(quest)).resolves.toBe("synced");

    const retried = await zoteroPassageOf(owner, quest);

    expect(retried.lastSync).toMatchObject({
      kind: "synced",
      notesSent: 1,
      waiting: 0,
    });
    await expect(sync(quest)).resolves.toBe("synced");
    expect(
      (await noteWrites(quest)).map(({ note }) => note).sort(),
    ).toStrictEqual(["<p>Austen note</p>", "<p>Zola note</p>"]);
  });

  test("a failed local refresh keeps the checkmark and note Zotero accepted", async () => {
    const owner = await testUser();
    const quest = await zoteroGrimoire(owner, {
      items: TWO_BOOKS,
      tag: "Read",
    });
    const { id: referenceId } = referenceBy(
      await zoteroPassageOf(owner, quest),
      "Austen",
    );

    await expect(
      markZoteroReference(
        owner.id,
        {
          questId: quest.questId,
          listId: quest.listId,
          referenceId,
        },
        true,
      ),
    ).resolves.toBe("saved");

    const origin = fakeZoteroOrigin();
    const { zoteroUserId } = quest.account;
    await writeNote(owner, quest, { author: "Austen" }, "Accepted in Zotero");
    const before = await zoteroPassageOf(owner, quest);

    await holdZoteroItems(origin, zoteroUserId);
    const running = sync(quest);
    await zoteroItemsHeld(origin, zoteroUserId);
    const db = getDb();
    const transaction = db.transaction.bind(db);
    const failedRefresh = vi
      .spyOn(db, "transaction")
      .mockImplementationOnce((work) =>
        transaction(async (tx) => {
          await work(tx);
          throw new Error("Injected refresh transaction failure");
        }),
      );
    try {
      await Promise.all([
        expect(running).rejects.toMatchObject({
          cause: { message: "Injected refresh transaction failure" },
        }),
        releaseZoteroItems(origin, zoteroUserId),
      ]);
    } finally {
      failedRefresh.mockRestore();
    }
    const failed = await zoteroPassageOf(owner, quest);

    expect(failed.syncedAt).toStrictEqual(before.syncedAt);
    expect(failed.lastSync).toMatchObject({
      kind: "failed",
      sent: 1,
      notesSent: 1,
      waiting: 0,
    });
    expect(referenceBy(failed, "Austen")).toMatchObject({
      checked: true,
      pending: undefined,
    });
    await expect(notesOn(quest, "Austen")).resolves.toMatchObject([
      { text: "Accepted in Zotero", waiting: false },
    ]);

    await expect(sync(quest)).resolves.toBe("synced");
    await expect(noteWrites(quest)).resolves.toHaveLength(1);
    await expect(zoteroTagWrites(origin, zoteroUserId)).resolves.toHaveLength(
      1,
    );
  });

  test("a note edited in Zotero shows Zotero's text, and a waiting note deleted there is added again", async () => {
    const [owner, member] = await Promise.all([testUser(), testUser()]);
    await Promise.all([named(owner, "Autumn"), named(member, "Rowan")]);
    const quest = await zoteroGrimoire(owner, {
      items: TWO_BOOKS,
      write: true,
    });
    await addMember(owner, quest.questId, member);
    const origin = fakeZoteroOrigin();
    const { zoteroUserId } = quest.account;
    await writeNote(member, quest, { author: "Austen" }, "Rowan's note");
    await writeNote(member, quest, { author: "Zola" }, "Another");
    await sync(quest);
    const initialWrites = await noteWrites(quest);
    const austen = initialWrites.find(
      ({ note }) => note === "<p>Rowan's note</p>",
    );
    const zola = initialWrites.find(({ note }) => note === "<p>Another</p>");
    requireTestCondition(
      austen !== undefined && zola !== undefined,
      "Both original notes were sent to Zotero",
    );

    // Someone edits the Austen note in Zotero; its writer is the owner now.
    await editZoteroNote(origin, zoteroUserId, austen.noteKey, {
      note: "<p>Autumn's words</p>",
    });
    // The Zola note is edited here, then deleted in Zotero before the sync.
    const [zolaNote] = await notesOn(quest, "Zola");
    await writeNote(
      member,
      quest,
      { author: "Zola", noteId: zolaNote?.id },
      "Another, longer",
    );
    await editZoteroNote(origin, zoteroUserId, zola.noteKey, {
      remove: true,
    });

    await expect(sync(quest)).resolves.toBe("synced");
    await expect(notesOn(quest, "Austen")).resolves.toMatchObject([
      { text: "Autumn's words", author: "Autumn", waiting: false },
    ]);

    const replacement = (await noteWrites(quest)).at(-1);
    requireTestCondition(replacement !== undefined, "The edit was sent");

    expect(replacement).toMatchObject({
      parentItem: zola.parentItem,
      note: "<p>Another, longer</p>",
    });
    expect(replacement.noteKey).not.toBe(zola.noteKey);
    await expect(notesOn(quest, "Zola")).resolves.toMatchObject([
      { text: "Another, longer", waiting: false, author: "Rowan" },
    ]);

    // A note deleted in Zotero that waits for nothing goes.
    await editZoteroNote(origin, zoteroUserId, replacement.noteKey, {
      remove: true,
    });

    await expect(sync(quest)).resolves.toBe("synced");
    await expect(notesOn(quest, "Zola")).resolves.toStrictEqual([]);
  });

  test("replacing a note deleted after the read keeps its local identity", async () => {
    const owner = await testUser();
    const quest = await zoteroGrimoire(owner, {
      items: TWO_BOOKS,
      write: true,
    });
    const origin = fakeZoteroOrigin();
    const { zoteroUserId } = quest.account;
    await writeNote(owner, quest, { author: "Austen" }, "Original");

    await expect(sync(quest)).resolves.toBe("synced");

    const [original] = await notesOn(quest, "Austen");
    const [created] = await noteWrites(quest);
    requireTestCondition(
      original !== undefined && created !== undefined,
      "The original note was synced",
    );

    await writeNote(
      owner,
      quest,
      { author: "Austen", noteId: original.id },
      "Edited",
    );
    const request = globalThis.fetch;
    const deletion = vi
      .spyOn(globalThis, "fetch")
      .mockImplementation(async (input, init) => {
        if (
          init?.method === "PATCH" &&
          String(input).endsWith(`/items/${created.noteKey}`)
        ) {
          await editZoteroNote(origin, zoteroUserId, created.noteKey, {
            remove: true,
          });
        }
        return request(input, init);
      });
    try {
      await expect(sync(quest)).resolves.toBe("synced");
    } finally {
      deletion.mockRestore();
    }

    await expect(notesOn(quest, "Austen")).resolves.toMatchObject([
      { id: original.id, text: "Edited", waiting: false },
    ]);
    expect((await noteWrites(quest)).at(-1)?.noteKey).not.toBe(created.noteKey);
    await expect(sync(quest)).resolves.toBe("synced");
    await expect(noteWrites(quest)).resolves.toHaveLength(2);
  });

  test("drops new notes and restores edited ones on Discard", async () => {
    const owner = await testUser();
    const quest = await zoteroGrimoire(owner, {
      items: TWO_BOOKS,
      write: true,
    });
    const [austen = ""] = quest.itemKeys;
    await addZoteroNote(
      fakeZoteroOrigin(),
      quest.account.zoteroUserId,
      austen,
      "<p>Kept</p>",
    );
    await sync(quest);
    const [note] = await notesOn(quest, "Austen");
    await writeNote(
      owner,
      quest,
      { author: "Austen", noteId: note?.id },
      "Lost",
    );
    await writeNote(owner, quest, { author: "Zola" }, "Never sent");

    expect((await zoteroPassageOf(owner, quest)).pending).toBe(2);

    await expect(
      discardZoteroChanges(owner.id, quest.questId, quest.listId),
    ).resolves.toBe(true);

    const after = await zoteroPassageOf(owner, quest);

    expect(after.pending).toBe(0);
    expect(referenceBy(after, "Austen").notes).toMatchObject([
      { text: "Kept", waiting: false },
    ]);
    expect(referenceBy(after, "Zola").notes).toStrictEqual([]);
  });

  test("sending notes needs write access, and a work that left drops its waiting note", async () => {
    const owner = await testUser();
    const quest = await zoteroGrimoire(owner, { items: TWO_BOOKS });
    const origin = fakeZoteroOrigin();
    const [austen = ""] = quest.itemKeys;
    await writeNote(owner, quest, { author: "Austen" }, "On Emma");
    await writeNote(owner, quest, { author: "Zola" }, "On Germinal");

    await expect(sync(quest)).resolves.toBe("no-write-access");

    const refused = await zoteroPassageOf(owner, quest);

    expect(refused.pending).toBe(2);
    expect(refused.lastSync).toMatchObject({
      kind: "failed",
      problem: "no-write-access",
      notesSent: 0,
    });
    await expect(noteWrites(quest)).resolves.toStrictEqual([]);

    await connectZotero(owner, quest.account, true);
    await editZoteroItem(origin, quest.account.zoteroUserId, austen, {
      collections: [],
    });

    await expect(sync(quest)).resolves.toBe("synced");
    await expect(noteWrites(quest)).resolves.toStrictEqual([
      expect.objectContaining({ note: "<p>On Germinal</p>" }),
    ]);

    const after = await zoteroPassageOf(owner, quest);

    expect(after.pending).toBe(0);
    expect(after.lastSync).toMatchObject({
      notesSent: 1,
      skipped: [{ key: austen }],
    });
  });
});

describe("Zotero reference notes", () => {
  test("renaming a former member expires the name on their reference note", async () => {
    const [owner, member] = await Promise.all([testUser(), testUser()]);
    const quest = await zoteroGrimoire(owner, { items: TWO_BOOKS });
    await addMember(owner, quest.questId, member);

    await expect(
      writeNote(member, quest, { author: "Zola" }, "Compare Hugo."),
    ).resolves.toBe("saved");
    await expect(
      removeFromGrimoire(owner.id, {
        questId: quest.questId,
        person: member.id,
      }),
    ).resolves.toBe(true);

    await expect(
      writeExpiresRead(
        () => notesOn(quest, "Zola"),
        () => saveUserName(member.id, "Rowan"),
      ),
    ).resolves.toBe(true);
    await expect(notesOn(quest, "Zola")).resolves.toMatchObject([
      { author: "Rowan" },
    ]);
  });
});
