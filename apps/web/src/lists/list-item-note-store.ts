import { and, count, eq, inArray, isNull } from "drizzle-orm";
import { listItemOpenTo } from "@/accounts/owner-scope.ts";
import { lockAccountForWrite } from "@/accounts/users-store.ts";
import { getDb, inTransaction, type Transaction } from "@/db/client.ts";
import { databaseInstant } from "@/db/database-clock.ts";
import { expireReads, keepRead } from "@/db/read-cache.ts";
import { listItemNotes } from "@/db/tables/list-item-notes.ts";
import { listItems } from "@/db/tables/lists.ts";
import { users } from "@/db/tables/users.ts";
import { withAppErrors } from "@/errors/to-app-error.ts";
import { parseUserId, type QuestId, type UserId } from "@/ids.ts";
import { NOTE_TEXT } from "@/notes/plain-note.ts";
import type { ListItemId } from "./list-item.ts";
import {
  LIST_ITEM_NOTE_ID,
  type ListItemNote,
  type ListItemNoteRequest,
} from "./list-item-note.ts";
import { lockListQuests } from "./list-moves.ts";

const LIVE_NOTE = isNull(listItemNotes.removedAt);

async function readListItemNotes(
  user: UserId,
  questId: QuestId,
  itemId: ListItemId,
): Promise<ListItemNote[]> {
  "use cache";
  const rows = await withAppErrors("readListItemNotes", () =>
    getDb()
      .select({
        id: listItemNotes.id,
        text: listItemNotes.text,
        createdAt: listItemNotes.createdAt,
        editedAt: listItemNotes.editedAt,
        authorId: users.id,
        author: users.name,
        revision: listItemNotes.revision,
      })
      .from(listItemNotes)
      .innerJoin(listItems, eq(listItems.id, listItemNotes.listItemId))
      .leftJoin(users, eq(users.id, listItemNotes.authorId))
      .where(
        and(
          eq(listItems.id, itemId),
          eq(listItems.questId, questId),
          listItemOpenTo(user),
          LIVE_NOTE,
        ),
      )
      .orderBy(listItemNotes.createdAt, listItemNotes.id),
  );
  keepRead(
    user,
    [questId],
    undefined,
    rows.flatMap(({ authorId }) => {
      if (authorId === null) {
        return [];
      }
      return parseUserId(authorId) ?? [];
    }),
  );
  return rows.map(({ authorId: _, id, ...note }) => ({
    ...note,
    id: LIST_ITEM_NOTE_ID.parse(id),
  }));
}

async function countListItemNotes(
  user: UserId,
  questId: QuestId,
  ids: readonly string[],
): Promise<ReadonlyMap<string, number>> {
  if (ids.length === 0) {
    return new Map();
  }
  const rows = await getDb()
    .select({ id: listItemNotes.listItemId, total: count() })
    .from(listItemNotes)
    .innerJoin(listItems, eq(listItems.id, listItemNotes.listItemId))
    .where(
      and(
        inArray(listItems.id, [...ids]),
        eq(listItems.questId, questId),
        listItemOpenTo(user),
        LIVE_NOTE,
      ),
    )
    .groupBy(listItemNotes.listItemId);
  return new Map(rows.map(({ id, total }) => [id, total]));
}

// These notes are part of the removed list item's inverse. A note already
// removed has its own Undo, which ends when its list item is removed.
async function notesForItemUndo(
  tx: Transaction,
  itemId: string,
): Promise<(typeof listItemNotes.$inferSelect)[]> {
  return await tx
    .select()
    .from(listItemNotes)
    .where(and(eq(listItemNotes.listItemId, itemId), LIVE_NOTE));
}

async function itemHasNotes(
  tx: Transaction,
  ids: readonly string[],
): Promise<boolean> {
  const [note] = await tx
    .select({ id: listItemNotes.id })
    .from(listItemNotes)
    .where(and(inArray(listItemNotes.listItemId, [...ids]), LIVE_NOTE))
    .limit(1);
  return note !== undefined;
}

type NoteResult =
  | { readonly kind: "saved"; readonly undoVersion?: number }
  | { readonly kind: "missing" | "changed" | "invalid-text" };

async function writeNote(
  tx: Transaction,
  user: UserId,
  { questId, itemId, change }: ListItemNoteRequest,
): Promise<NoteResult> {
  if (!(await lockAccountForWrite(tx, user))) {
    return { kind: "missing" };
  }
  const [quest] = await lockListQuests(tx, user, [questId]);
  if (quest === undefined) {
    return { kind: "missing" };
  }
  const [item] = await tx
    .select({ id: listItems.id })
    .from(listItems)
    .where(and(eq(listItems.questId, questId), eq(listItems.id, itemId)));
  if (item === undefined) {
    return { kind: "missing" };
  }
  if (change.kind === "add" || change.kind === "edit") {
    const text = NOTE_TEXT.safeParse(change.text).data;
    if (text === undefined) {
      return { kind: "invalid-text" };
    }
    if (change.kind === "add") {
      await tx
        .insert(listItemNotes)
        .values({ listItemId: itemId, authorId: user, text });
      return { kind: "saved" };
    }
    return await updateNote(tx, itemId, { ...change, text }, user);
  }
  return await updateNote(tx, itemId, change, user);
}

async function updateNote(
  tx: Transaction,
  itemId: ListItemId,
  change: Exclude<ListItemNoteRequest["change"], { readonly kind: "add" }>,
  user: UserId,
): Promise<NoteResult> {
  const target = and(
    eq(listItemNotes.id, change.id),
    eq(listItemNotes.listItemId, itemId),
  );
  const [note] = await tx.select().from(listItemNotes).where(target);
  if (note === undefined) {
    return { kind: "missing" };
  }
  if (change.kind === "undo") {
    if (
      note.removedAt === null ||
      note.removedBy !== user ||
      note.revision !== change.revision
    ) {
      return { kind: "changed" };
    }
    await tx
      .update(listItemNotes)
      .set({
        removedAt: null,
        removedBy: null,
        revision: note.revision + 1,
      })
      .where(target);
    return { kind: "saved" };
  }
  if (note.removedAt !== null || note.revision !== change.revision) {
    return { kind: "changed" };
  }
  const revision = note.revision + 1;
  if (change.kind === "edit") {
    if (note.text !== change.text) {
      await tx
        .update(listItemNotes)
        .set({
          text: change.text,
          editedAt: databaseInstant(),
          revision,
        })
        .where(target);
    }
    return { kind: "saved" };
  }
  await tx
    .update(listItemNotes)
    .set({
      removedAt: databaseInstant(),
      removedBy: user,
      revision,
    })
    .where(target);
  return { kind: "saved", undoVersion: revision };
}

async function changeListItemNote(
  user: UserId,
  request: ListItemNoteRequest,
): Promise<NoteResult> {
  const result = await withAppErrors("changeListItemNote", () =>
    inTransaction((tx) => writeNote(tx, user, request)),
  );
  if (result.kind === "saved") {
    expireReads({ quests: [request.questId] });
  }
  return result;
}

export {
  changeListItemNote,
  countListItemNotes,
  itemHasNotes,
  notesForItemUndo,
  readListItemNotes,
};
