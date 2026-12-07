import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import {
  listChangeOpenTo,
  listItemOpenTo,
  listOpenTo,
} from "@/accounts/owner-scope.ts";
import { lockAccountForWrite } from "@/accounts/users-store.ts";
import type { Transaction } from "@/db/client.ts";
import { events } from "@/db/tables/events.ts";
import { listChanges } from "@/db/tables/list-changes.ts";
import { listItemNotes } from "@/db/tables/list-item-notes.ts";
import { listItems, lists } from "@/db/tables/lists.ts";
import { users } from "@/db/tables/users.ts";
import { QUEST_ID, type QuestId, USER_ID, type UserId } from "@/ids.ts";
import { CADENCES } from "@/streaks/streaks.ts";
import type { ListId } from "./list.ts";
import { LIST_ITEM_ID } from "./list-item.ts";
import { LIST_ITEM_NOTE_RECORD } from "./list-item-note.ts";
import { itemHasNotes } from "./list-item-note-store.ts";
import { LIST_ITEM_RECORD, SAVED_INSTANT } from "./list-item-record.ts";
import { moveItemHistory } from "./list-moves.ts";
import { LIST_ITEM_COLUMNS } from "./quest-today.ts";

const CHECK_OFF = z.object({
  id: z.guid(),
  userId: USER_ID,
  questId: QUEST_ID,
  event: z.literal("checking-off"),
  source: z.string(),
  gainedAt: SAVED_INSTANT,
  recordedAt: SAVED_INSTANT.optional(),
  checkOffCadence: z.enum(CADENCES).nullable().optional(),
  earnedQuestId: QUEST_ID.nullable().optional(),
  earnedSource: z.string().nullable().optional(),
  checkOffDay: z.iso.date().nullable().optional(),
});

const LIST_INVERSE = z.object({
  kind: z.enum([
    "add",
    "edit",
    "date",
    "split",
    "check",
    "recurring",
    "remove",
    "move",
    "place",
  ]),
  before: LIST_ITEM_RECORD.optional(),
  after: LIST_ITEM_RECORD.optional(),
  // The list items a split added after the item it split.
  added: z.array(LIST_ITEM_RECORD).optional(),
  neighbour: LIST_ITEM_ID.optional(),
  notes: z.array(LIST_ITEM_NOTE_RECORD).optional(),
  checkOff: CHECK_OFF.optional(),
  checkOffAfter: CHECK_OFF.optional(),
});

type Inverse = z.infer<typeof LIST_INVERSE>;
type SavedRow = z.infer<typeof LIST_ITEM_RECORD>;
type Row = typeof listItems.$inferSelect;
// A record's check-off as it was saved, which the effective checkedOff
// overrides on a recurring task checked off before today.
function savedCheckOff(
  row: SavedRow,
): Pick<Row, "checkedOff" | "checkedOffOn"> {
  return { checkedOff: row.checkedOff, checkedOffOn: row.checkedOffOn };
}
interface Scope {
  readonly tx: Transaction;
  readonly user: UserId;
  readonly questId: QuestId;
  readonly checkOffAccount: UserId | undefined;
}

async function undoCheckOff(
  { tx, checkOffAccount }: Scope,
  { after, checkOff, checkOffAfter }: Inverse,
): Promise<void> {
  if (checkOffAfter?.id === checkOff?.id) {
    return;
  }
  if (after?.checkedOff === true && checkOffAfter !== undefined) {
    await tx
      .delete(events)
      .where(
        and(eq(events.id, checkOffAfter.id), eq(events.questId, after.questId)),
      );
  }
  if (
    after?.checkedOff !== true &&
    checkOff !== undefined &&
    checkOff.userId === checkOffAccount
  ) {
    await tx
      .insert(events)
      .values({
        ...checkOff,
        recordedAt: checkOff.recordedAt ?? checkOff.gainedAt,
      })
      .onConflictDoNothing();
  }
}

async function restoredPosition(
  { tx, user, questId }: Scope,
  listId: ListId,
  neighbour?: SavedRow["id"],
): Promise<number> {
  const scope = and(
    eq(listItems.questId, questId),
    eq(listItems.listId, listId),
    listItemOpenTo(user),
  );
  if (neighbour !== undefined) {
    const [anchor] = await tx
      .select({ position: listItems.position })
      .from(listItems)
      .where(and(scope, eq(listItems.id, neighbour)));
    if (anchor !== undefined) {
      await tx
        .update(listItems)
        .set({ position: sql`${listItems.position} + 1` })
        .where(and(scope, sql`${listItems.position} >= ${anchor.position}`));
      return anchor.position;
    }
  }
  const [last] = await tx
    .select({ position: listItems.position })
    .from(listItems)
    .where(scope)
    .orderBy(desc(listItems.position))
    .limit(1);
  return (last?.position ?? -1) + 1;
}

// Whether a row's task and date are as a record saved them.
function sameTask(a: Row, b: SavedRow): boolean {
  return (
    a.taskNumber === b.taskNumber &&
    a.checkedOff === b.checkedOff &&
    a.recurring === b.recurring &&
    a.cadence === b.cadence &&
    a.day === b.day
  );
}

// Gives a split list item its text back and removes the parts the split
// added, unless the item or any part has changed since.
async function unsplit(
  { tx, user }: Scope,
  { added = [] }: Inverse,
  {
    current,
    before,
    after,
  }: {
    readonly current: Row;
    readonly before: SavedRow;
    readonly after: SavedRow;
  },
): Promise<boolean> {
  if (current.text !== after.text || current.listId !== after.listId) {
    return false;
  }
  const ids = added.map(({ id }) => id);
  const parts = and(inArray(listItems.id, ids), listItemOpenTo(user));
  const present = await tx
    .select(LIST_ITEM_COLUMNS)
    .from(listItems)
    .where(parts);
  const unchanged = added.every((part) =>
    present.some(
      (row) =>
        row.id === part.id &&
        row.text === part.text &&
        row.listId === part.listId &&
        sameTask(row, part),
    ),
  );
  if (!unchanged || (await itemHasNotes(tx, ids))) {
    return false;
  }
  await tx
    .update(listItems)
    .set({ text: before.text })
    .where(and(eq(listItems.id, current.id), listItemOpenTo(user)));
  await tx.delete(listItems).where(parts);
  return true;
}

async function reverseExisting(
  scope: Scope,
  inverse: Inverse,
  rows: {
    readonly current: Row;
    readonly before: SavedRow;
    readonly after: SavedRow;
  },
): Promise<boolean> {
  const { tx, user } = scope;
  const { current, before, after } = rows;
  const target = and(eq(listItems.id, current.id), listItemOpenTo(user));
  switch (inverse.kind) {
    case "edit":
      if (current.text !== after.text) {
        return false;
      }
      await tx.update(listItems).set({ text: before.text }).where(target);
      return true;
    case "date":
      if (current.text !== after.text || current.day !== after.day) {
        return false;
      }
      await tx
        .update(listItems)
        .set({ text: before.text, day: before.day })
        .where(target);
      return true;
    case "split":
      return unsplit(scope, inverse, rows);
    case "check":
      if (
        current.taskNumber !== after.taskNumber ||
        current.checkedOff !== after.checkedOff
      ) {
        return false;
      }
      await tx.update(listItems).set(savedCheckOff(before)).where(target);
      await undoCheckOff(scope, inverse);
      return true;
    case "recurring":
      if (
        current.taskNumber !== after.taskNumber ||
        current.recurring !== after.recurring ||
        current.cadence !== after.cadence
      ) {
        return false;
      }
      await tx
        .update(listItems)
        .set({
          recurring: before.recurring,
          cadence: before.cadence,
          recurringSince: before.recurringSince ?? null,
        })
        .where(target);
      return true;
    case "move":
    case "place": {
      if (
        current.listId !== after.listId ||
        (before.questId !== after.questId && current.text !== after.text) ||
        current.position !== after.position ||
        !sameTask(current, after)
      ) {
        return false;
      }
      const position = await restoredPosition(
        { ...scope, questId: before.questId },
        before.listId,
        inverse.neighbour,
      );
      if (before.questId !== after.questId) {
        await moveItemHistory(
          tx,
          { source: after.questId, destination: before.questId },
          current,
          before.taskNumber,
        );
      }
      await tx
        .update(listItems)
        .set({
          questId: before.questId,
          listId: before.listId,
          movedAt: before.movedAt ?? null,
          position,
          taskNumber: before.taskNumber,
          ...savedCheckOff(before),
          recurring: before.recurring,
          recurringSince: before.recurringSince ?? null,
          cadence: before.cadence,
          day: before.day,
        })
        .where(target);
      // A move to a list of another type changed the item's type.
      await undoCheckOff(scope, inverse);
      return true;
    }
    default:
      return false;
  }
}

async function reverse(
  scope: Scope,
  inverse: Inverse,
  noteAuthors: ReadonlySet<UserId>,
): Promise<boolean> {
  const { tx, user, questId } = scope;
  const { before, after, notes = [] } = inverse;
  const id = after?.id ?? before?.id;
  if (id === undefined) {
    return false;
  }
  const target = and(
    eq(listItems.id, id),
    eq(listItems.questId, after?.questId ?? questId),
    listItemOpenTo(user),
  );
  let columns = { ...LIST_ITEM_COLUMNS };
  if (inverse.kind === "move") {
    columns = {
      ...columns,
      checkedOff: sql<boolean>`${listItems.checkedOff}`.mapWith(Boolean),
    };
  }
  const [current] = await tx
    .select(columns)
    .from(listItems)
    .where(target)
    .for("update");
  if (after === undefined && before !== undefined && current === undefined) {
    const position = await restoredPosition(
      scope,
      before.listId,
      inverse.neighbour,
    );
    await tx.insert(listItems).values({ ...before, position });
    if (notes.length > 0) {
      await tx.insert(listItemNotes).values(
        notes.map((note) => {
          if (note.authorId !== null && !noteAuthors.has(note.authorId)) {
            return { ...note, authorId: null };
          }
          return note;
        }),
      );
    }
    return true;
  }
  if (after === undefined || current === undefined) {
    return false;
  }
  if (before !== undefined) {
    const [source] = await tx
      .select({ id: lists.id })
      .from(lists)
      .where(
        and(
          eq(lists.id, before.listId),
          eq(lists.questId, before.questId),
          listOpenTo(user),
        ),
      );
    if (source === undefined) {
      return false;
    }
    return reverseExisting(scope, inverse, { before, after, current });
  }
  if (
    current.text !== after.text ||
    !sameTask(current, after) ||
    current.listId !== after.listId ||
    (await itemHasNotes(tx, [id]))
  ) {
    return false;
  }
  await tx.delete(listItems).where(target);
  return true;
}

interface ListTarget {
  readonly questId: QuestId;
  readonly listId: ListId;
}

interface PreparedUndo {
  readonly id: string;
  readonly version: number;
  readonly quests: readonly QuestId[];
  readonly checkOffAccount: UserId | undefined;
  readonly noteAuthors: ReadonlySet<UserId>;
}

async function readListChange(
  tx: Transaction,
  user: UserId,
  { questId, listId }: ListTarget,
  version: number,
): Promise<
  Pick<typeof listChanges.$inferSelect, "id" | "inverse"> | undefined
> {
  const [row] = await tx
    .select({ id: listChanges.id, inverse: listChanges.inverse })
    .from(listChanges)
    .innerJoin(lists, eq(lists.id, listChanges.listId))
    .where(
      and(
        eq(listChanges.listId, listId),
        eq(listChanges.version, version),
        eq(lists.questId, questId),
        listOpenTo(user),
      ),
    );
  return row;
}

// Undo may restore someone else's event. Lock that account before the
// quest, in the same order that account deletion takes locks.
async function prepareListUndo(
  tx: Transaction,
  user: UserId,
  target: ListTarget,
  version: number,
): Promise<PreparedUndo | undefined> {
  const row = await readListChange(tx, user, target, version);
  if (row === undefined) {
    return;
  }
  const inverse = LIST_INVERSE.safeParse(row.inverse).data;
  let checkOffAccount: UserId | undefined;
  if (
    inverse?.checkOff !== undefined &&
    inverse.after?.checkedOff !== true &&
    inverse.checkOff.id !== inverse.checkOffAfter?.id
  ) {
    const actor = inverse.checkOff.userId;
    if (actor === user || (await lockAccountForWrite(tx, actor))) {
      checkOffAccount = actor;
    }
  }
  const authors =
    inverse?.notes?.flatMap(({ authorId }) => authorId ?? []) ?? [];
  const noteAuthors = new Set<UserId>();
  if (authors.length > 0) {
    const locked = await tx
      .select({ id: users.id })
      .from(users)
      .where(inArray(users.id, authors))
      .orderBy(users.id)
      .for("key share");
    for (const { id } of locked) {
      noteAuthors.add(USER_ID.parse(id));
    }
  }
  const sides = [inverse?.before, inverse?.after];
  return {
    id: row.id,
    version,
    checkOffAccount,
    noteAuthors,
    quests: sides.flatMap((side) => {
      if (side === undefined) {
        return [];
      }
      return [side.questId];
    }),
  };
}

async function undoListChange(
  tx: Transaction,
  user: UserId,
  { questId, listId }: ListTarget,
  prepared: PreparedUndo | undefined,
): Promise<"saved" | "missing" | "unchanged"> {
  if (prepared === undefined) {
    return "missing";
  }
  // Another undo can consume the inverse while we wait for the quest.
  const row = await readListChange(
    tx,
    user,
    { questId, listId },
    prepared.version,
  );
  if (row?.id !== prepared.id) {
    return "missing";
  }
  const inverse = LIST_INVERSE.safeParse(row.inverse).data;
  if (
    inverse === undefined ||
    !(await reverse(
      { tx, user, questId, checkOffAccount: prepared.checkOffAccount },
      inverse,
      prepared.noteAuthors,
    ))
  ) {
    return "unchanged";
  }
  const ids = new Set<string>([listId]);
  for (const side of [inverse.before, inverse.after]) {
    if (side !== undefined) {
      ids.add(side.listId);
    }
  }
  // A cross-list move leaves the same inverse in both lists.
  await tx
    .update(listChanges)
    .set({ inverse: null })
    .where(
      and(
        inArray(listChanges.listId, [...ids]),
        sql`${listChanges.inverse} = ${JSON.stringify(inverse)}::jsonb`,
        listChangeOpenTo(user),
      ),
    );
  await tx
    .update(lists)
    .set({ version: sql`${lists.version} + 1` })
    .where(and(inArray(lists.id, [...ids]), listOpenTo(user)));
  return "saved";
}

export type { Inverse, PreparedUndo };
export { CHECK_OFF, LIST_INVERSE, prepareListUndo, undoListChange };
