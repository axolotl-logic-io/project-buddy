import { and, eq, getTableColumns, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import {
  listChangeOpenTo,
  listItemOpenTo,
  listOpenTo,
} from "@/accounts/owner-scope.ts";
import { lockAccountForWrite } from "@/accounts/users-store.ts";
import type { Transaction } from "@/db/client.ts";
import { events, sharedHealing } from "@/db/tables/events.ts";
import { listChanges } from "@/db/tables/list-changes.ts";
import { listItemNotes } from "@/db/tables/list-item-notes.ts";
import { listItems, lists } from "@/db/tables/lists.ts";
import { users } from "@/db/tables/users.ts";
import { QUEST_ID, type QuestId, USER_ID, type UserId } from "@/ids.ts";
import { CADENCES } from "@/streaks/streaks.ts";
import type { ListId } from "./list.ts";
import { LIST_ITEM_ID, type ListItemId } from "./list-item.ts";
import { LIST_ITEM_RECORD, SAVED_INSTANT } from "./list-item-record.ts";
import {
  insertionPosition,
  insertSplitParts,
  moveItemHistory,
  nextItem,
} from "./list-moves.ts";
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
  recipients: z.array(USER_ID).optional(),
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
  redo: z.literal(true).optional(),
  // Both lists get a copy of the same move, even with different versions.
  moveId: z.guid().optional(),
  before: LIST_ITEM_RECORD.optional(),
  after: LIST_ITEM_RECORD.optional(),
  // The list items a split added after the item it split.
  added: z.array(LIST_ITEM_RECORD).optional(),
  neighbour: LIST_ITEM_ID.optional(),
  // Older saved Undo records carry imprint notes. Keep accepting their shape
  // so the item's Undo still works after the notes feature is removed.
  notes: z
    .array(
      z.object({
        id: z.guid().toLowerCase(),
        revision: z.number().int().nonnegative(),
        listItemId: LIST_ITEM_ID,
        authorId: USER_ID.nullable(),
        text: z.string(),
        createdAt: SAVED_INSTANT,
        editedAt: SAVED_INSTANT.nullable(),
      }),
    )
    .optional(),
  checkOff: CHECK_OFF.optional(),
  checkOffAfter: CHECK_OFF.optional(),
});

type Inverse = z.infer<typeof LIST_INVERSE>;
type SavedRow = z.infer<typeof LIST_ITEM_RECORD>;
type Row = typeof listItems.$inferSelect;

interface ExistingRows {
  readonly current: Row;
  readonly before: SavedRow;
  readonly after: SavedRow;
}

interface Scope {
  readonly tx: Transaction;
  readonly user: UserId;
  readonly checkOffAccount: UserId | undefined;
  readonly healingRecipients: readonly UserId[];
}

function checkOffToRestore(inverse?: Inverse): Inverse["checkOff"] {
  if (
    inverse?.after?.checkedOff !== true &&
    inverse?.checkOff?.id !== inverse?.checkOffAfter?.id
  ) {
    return inverse?.checkOff;
  }
  return undefined;
}

async function undoCheckOff(
  { tx, checkOffAccount, healingRecipients }: Scope,
  inverse: Inverse,
): Promise<void> {
  const { after, checkOff, checkOffAfter } = inverse;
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
  const restore = checkOffToRestore(inverse);
  if (restore !== undefined && restore.userId === checkOffAccount) {
    const { recipients, ...saved } = restore;
    const [restored] = await tx
      .insert(events)
      .values({
        ...saved,
        recordedAt: saved.recordedAt ?? saved.gainedAt,
      })
      .onConflictDoNothing()
      .returning({ id: events.id });
    if (restored !== undefined && healingRecipients.length > 0) {
      await tx
        .insert(sharedHealing)
        .values(
          healingRecipients.map((userId) => ({ userId, eventId: restored.id })),
        );
    }
  }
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

// Whether an imprint still has the content and task state saved for reversal.
function sameImprint(current: Row, saved: SavedRow): boolean {
  return (
    current.text === saved.text &&
    current.listId === saved.listId &&
    sameTask(current, saved)
  );
}

function sameCadence(
  a: Pick<SavedRow, "recurring" | "cadence" | "recurringSince">,
  b: Pick<SavedRow, "recurring" | "cadence" | "recurringSince">,
): boolean {
  return (
    a.recurring === b.recurring &&
    a.cadence === b.cadence &&
    a.recurringSince?.getTime() === b.recurringSince?.getTime()
  );
}

// Only reverse edit fields that still have the values the edit saved.
// The resulting snapshots also limit Redo to the fields Undo restored.
function editBefore({ current, before, after }: ExistingRows): SavedRow {
  const saved = { ...before };
  if (current.text !== after.text) {
    saved.text = after.text;
  }
  if (current.taskNumber !== after.taskNumber || !sameCadence(current, after)) {
    saved.recurring = after.recurring;
    saved.cadence = after.cadence;
    saved.recurringSince = after.recurringSince;
  }
  return saved;
}

// Gives a split list item its text back and removes the parts the split
// added, unless the item or any part has changed since.
async function unsplit(
  { tx, user }: Scope,
  added: readonly SavedRow[],
): Promise<boolean> {
  const ids = added.map(({ id }) => id);
  const parts = and(inArray(listItems.id, ids), listItemOpenTo(user));
  const present = await tx
    .select(LIST_ITEM_COLUMNS)
    .from(listItems)
    .where(parts);
  const unchanged = added.every((part) =>
    present.some((row) => row.id === part.id && sameImprint(row, part)),
  );
  if (!unchanged) {
    return false;
  }
  await tx.delete(listItems).where(parts);
  return true;
}

async function reverseExisting(
  scope: Scope,
  inverse: Inverse,
  rows: ExistingRows,
): Promise<number | undefined> {
  const { tx, user } = scope;
  const { current, before, after } = rows;
  const target = and(eq(listItems.id, current.id), listItemOpenTo(user));
  let update: Partial<typeof listItems.$inferInsert>;
  switch (inverse.kind) {
    case "edit": {
      const changesText = before.text !== after.text;
      const changesCadence = !sameCadence(before, after);
      update = {};
      if (changesText) {
        update.text = before.text;
      }
      if (changesCadence) {
        update.recurring = before.recurring;
        update.cadence = before.cadence;
        update.recurringSince = before.recurringSince ?? null;
      }
      if (!(changesText || changesCadence)) {
        return;
      }
      break;
    }
    case "date":
    case "split": {
      if (
        current.text !== after.text ||
        (inverse.kind === "date" && current.day !== after.day) ||
        (inverse.kind === "split" && current.listId !== after.listId)
      ) {
        return;
      }
      if (inverse.kind === "split") {
        const added = inverse.added ?? [];
        if (inverse.redo === true) {
          if (added.length === 0) {
            return;
          }
          await insertSplitParts(tx, user, current, added);
        } else if (!(await unsplit(scope, added))) {
          return;
        }
      }
      update = { text: before.text };
      if (inverse.kind === "date") {
        update.day = before.day;
      }
      break;
    }
    case "check":
      if (
        current.taskNumber !== after.taskNumber ||
        current.checkedOff !== after.checkedOff ||
        (inverse.redo === true && current.checkedOffOn !== after.checkedOffOn)
      ) {
        return;
      }
      update = {
        checkedOff: before.checkedOff,
        checkedOffOn: before.checkedOffOn,
      };
      break;
    case "recurring":
      if (
        current.taskNumber !== after.taskNumber ||
        current.recurring !== after.recurring ||
        current.cadence !== after.cadence
      ) {
        return;
      }
      update = {
        recurring: before.recurring,
        cadence: before.cadence,
        recurringSince: before.recurringSince ?? null,
      };
      break;
    case "move":
    case "place": {
      if (
        current.listId !== after.listId ||
        (before.questId !== after.questId && current.text !== after.text) ||
        current.position !== after.position ||
        !sameTask(current, after)
      ) {
        return;
      }
      const position = await insertionPosition(
        tx,
        user,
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
      update = {
        questId: before.questId,
        listId: before.listId,
        movedAt: before.movedAt ?? null,
        position,
        taskNumber: before.taskNumber,
        checkedOff: before.checkedOff,
        checkedOffOn: before.checkedOffOn,
        recurring: before.recurring,
        recurringSince: before.recurringSince ?? null,
        cadence: before.cadence,
        day: before.day,
      };
      break;
    }
    default:
      return;
  }
  await tx.update(listItems).set(update).where(target);
  if (
    inverse.kind === "check" ||
    inverse.kind === "move" ||
    inverse.kind === "place"
  ) {
    await undoCheckOff(scope, inverse);
  }
  return update.position ?? current.position;
}

function flipped(inverse: Inverse): Inverse {
  let redo: Inverse["redo"];
  if (inverse.redo !== true) {
    redo = true;
  }
  return {
    ...inverse,
    redo,
    before: inverse.after,
    after: inverse.before,
    neighbour: undefined,
    checkOff: inverse.checkOffAfter,
    checkOffAfter: inverse.checkOff,
  };
}

async function reverse(
  scope: Scope,
  inverse: Inverse,
  noteAuthors: ReadonlySet<UserId>,
): Promise<Inverse | undefined> {
  const { tx, user } = scope;
  const { before, after, notes = [] } = inverse;
  const recorded = after ?? before;
  if (recorded === undefined) {
    return;
  }
  const target = and(
    eq(listItems.id, recorded.id),
    eq(listItems.questId, recorded.questId),
    listItemOpenTo(user),
  );
  let columns:
    | typeof LIST_ITEM_COLUMNS
    | ReturnType<typeof getTableColumns<typeof listItems>> = LIST_ITEM_COLUMNS;
  if (
    inverse.kind === "move" ||
    (inverse.redo === true && inverse.kind === "check")
  ) {
    columns = getTableColumns(listItems);
  }
  const [current] = await tx
    .select(columns)
    .from(listItems)
    .where(target)
    .for("update");
  if (after === undefined && before !== undefined && current === undefined) {
    const position = await insertionPosition(
      tx,
      user,
      before.listId,
      inverse.neighbour,
    );
    await tx.insert(listItems).values({ ...before, position });
    const restoredNotes = notes.map((note) => {
      if (note.authorId !== null && !noteAuthors.has(note.authorId)) {
        return { ...note, authorId: null };
      }
      return note;
    });
    if (restoredNotes.length > 0) {
      await tx.insert(listItemNotes).values(restoredNotes);
    }
    return {
      ...flipped(inverse),
      after: { ...before, position },
      notes: restoredNotes,
    };
  }
  if (after === undefined || current === undefined) {
    return;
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
      return;
    }
    const changesPosition = inverse.kind === "place" || inverse.kind === "move";
    let neighbour: ListItemId | undefined;
    if (changesPosition) {
      neighbour = await nextItem(tx, user, current);
    }
    let saved = before;
    if (inverse.kind === "edit") {
      saved = editBefore({ before, after, current });
    }
    const position = await reverseExisting(scope, inverse, {
      before: saved,
      after,
      current,
    });
    if (position === undefined) {
      return;
    }
    if (changesPosition) {
      saved = { ...before, position };
    }
    return { ...flipped(inverse), after: saved, neighbour };
  }
  if (!sameImprint(current, after)) {
    return;
  }
  const neighbour = await nextItem(tx, user, current);
  await tx.delete(listItems).where(target);
  return { ...flipped(inverse), neighbour };
}

interface ListTarget {
  readonly questId: QuestId;
  readonly listId: ListId;
}

interface PreparedReversal {
  readonly id: string;
  readonly version: number;
  readonly kind: "undo" | "redo";
  readonly inverse: Inverse | undefined;
  readonly quests: readonly QuestId[];
  readonly activeQuest: QuestId | undefined;
  readonly checkOffAccount: UserId | undefined;
  readonly healingRecipients: readonly UserId[];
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
async function prepareListReversal(
  tx: Transaction,
  user: UserId,
  target: ListTarget,
  { version, kind }: Pick<PreparedReversal, "version" | "kind">,
): Promise<PreparedReversal | undefined> {
  const row = await readListChange(tx, user, target, version);
  if (row === undefined) {
    return;
  }
  const inverse = LIST_INVERSE.safeParse(row.inverse).data;
  let checkOffAccount: UserId | undefined;
  let recipients: readonly UserId[] = [];
  const restore = checkOffToRestore(inverse);
  if (
    restore !== undefined &&
    (restore.userId === user || (await lockAccountForWrite(tx, restore.userId)))
  ) {
    checkOffAccount = restore.userId;
    recipients = restore.recipients ?? [];
  }
  const authors =
    inverse?.notes?.flatMap(({ authorId }) => authorId ?? []) ?? [];
  const existingAccounts = new Set<UserId>();
  const restores = [...new Set([...authors, ...recipients])];
  if (restores.length > 0) {
    const locked = await tx
      .select({ id: users.id })
      .from(users)
      .where(inArray(users.id, restores))
      .orderBy(users.id)
      .for("key share");
    for (const { id } of locked) {
      existingAccounts.add(USER_ID.parse(id));
    }
  }
  const sides = [inverse?.before, inverse?.after];
  let activeQuest: QuestId | undefined;
  if (
    kind === "redo" &&
    (inverse?.kind === "move" ||
      (inverse?.kind === "add" && inverse.before?.recurring === true) ||
      (inverse?.kind === "edit" &&
        inverse.before !== undefined &&
        inverse.after !== undefined &&
        !sameCadence(inverse.before, inverse.after)))
  ) {
    activeQuest = inverse.before?.questId;
  }
  return {
    id: row.id,
    version,
    kind,
    inverse,
    checkOffAccount,
    healingRecipients: recipients.filter((id) => existingAccounts.has(id)),
    noteAuthors: existingAccounts,
    activeQuest,
    quests: sides.flatMap((side) => side?.questId ?? []),
  };
}

function affectedLists(listId: ListId, inverse: Inverse): Set<ListId> {
  const ids = new Set([listId]);
  for (const side of [inverse.before, inverse.after]) {
    if (side !== undefined) {
      ids.add(side.listId);
    }
  }
  return ids;
}

async function saveListInverse(
  tx: Transaction,
  user: UserId,
  listId: ListId,
  inverse: Inverse,
): Promise<number> {
  const ids = affectedLists(listId, inverse);
  const versions = await tx
    .update(lists)
    .set({ version: sql`${lists.version} + 1` })
    .where(and(inArray(lists.id, [...ids]), listOpenTo(user)))
    .returning({ listId: lists.id, version: lists.version });
  const source = versions.find((row) => row.listId === listId);
  if (source === undefined) {
    throw new Error("The changed list has no version");
  }
  let saved = inverse;
  if (ids.size > 1) {
    saved = { ...inverse, moveId: crypto.randomUUID() };
  }
  await tx
    .insert(listChanges)
    .values(versions.map((version) => ({ ...version, inverse: saved })));
  return source.version;
}

async function reverseListChange(
  tx: Transaction,
  user: UserId,
  { questId, listId }: ListTarget,
  prepared: PreparedReversal | undefined,
): Promise<number | "missing" | "unchanged"> {
  if (prepared === undefined) {
    return "missing";
  }
  const { kind, inverse } = prepared;
  // Another request can consume the inverse while we wait for the quest.
  const row = await readListChange(
    tx,
    user,
    { questId, listId },
    prepared.version,
  );
  if (row?.id !== prepared.id) {
    return "missing";
  }
  if (
    row.inverse === null ||
    inverse === undefined ||
    (inverse.redo === true) !== (kind === "redo")
  ) {
    return "unchanged";
  }
  const ids = affectedLists(listId, inverse);
  let sameChange = eq(listChanges.id, row.id);
  if (ids.size > 1) {
    sameChange = sql`${listChanges.inverse} = ${JSON.stringify(row.inverse)}::jsonb`;
  }
  const changeRows = and(
    inArray(listChanges.listId, [...ids]),
    sameChange,
    listChangeOpenTo(user),
  );
  // Redo only while this is the latest change in every affected list.
  if (kind === "redo") {
    const current = await tx
      .select({ id: listChanges.id })
      .from(listChanges)
      .innerJoin(
        lists,
        and(
          eq(lists.id, listChanges.listId),
          eq(lists.version, listChanges.version),
        ),
      )
      .where(changeRows);
    if (
      current.length !== ids.size ||
      !current.some(({ id }) => id === row.id)
    ) {
      return "unchanged";
    }
  }
  const next = await reverse(
    {
      tx,
      user,
      checkOffAccount: prepared.checkOffAccount,
      healingRecipients: prepared.healingRecipients,
    },
    inverse,
    prepared.noteAuthors,
  );
  if (next === undefined) {
    return "unchanged";
  }
  // A cross-list move leaves the same inverse in both lists.
  await tx.update(listChanges).set({ inverse: null }).where(changeRows);
  return saveListInverse(tx, user, listId, next);
}

export type { Inverse, PreparedReversal };
export {
  CHECK_OFF,
  LIST_INVERSE,
  prepareListReversal,
  reverseListChange,
  saveListInverse,
};
