import { and, desc, eq, sql } from "drizzle-orm";
import { listItemOpenTo, listOpenTo } from "@/accounts/owner-scope.ts";
import { lockAccountForWrite } from "@/accounts/users-store.ts";
import { getDb, inTransaction, type Transaction } from "@/db/client.ts";
import { databaseNow } from "@/db/database-clock.ts";
import { moveBefore } from "@/db/move-before.ts";
import { expireReads } from "@/db/read-cache.ts";
import { listItems, lists } from "@/db/tables/lists.ts";
import { quests } from "@/db/tables/quests.ts";
import { withAppErrors } from "@/errors/to-app-error.ts";
import {
  latestCheckOff,
  recordCheckOff,
  recordEvents,
  takeBackEvents,
} from "@/experience/experience-store.ts";
import { QUEST_ID, type QuestId, type UserId } from "@/ids.ts";
import { keepQuestReadToday } from "@/quests/quest-reads.ts";
import type { Cadence } from "@/streaks/streaks.ts";
import {
  ITEM_LIST_TYPE,
  type ItemListType,
  type ListId,
  listItemText,
  sameText,
} from "./list.ts";
import {
  LIST_ITEM_ID,
  type ListItemChange,
  type ListItemId,
} from "./list-item.ts";
import {
  countListItemNotes,
  notesForItemUndo,
} from "./list-item-note-store.ts";
import {
  lockListQuests,
  moveItemHistory,
  reserveTaskNumbers,
} from "./list-moves.ts";
import { type List, readList, toList } from "./list-store.ts";
import {
  CHECK_OFF,
  type Inverse,
  LIST_INVERSE,
  type PreparedReversal,
  prepareListReversal,
  reverseListChange,
  saveListInverse,
} from "./list-undo.ts";
import {
  checkedOffOn,
  LIST_ITEM_COLUMNS,
  type ListItemColumns,
  listItemColumnsAt,
  questTodayOf,
} from "./quest-today.ts";
import { retype } from "./retype.ts";

type Row = typeof listItems.$inferSelect;

interface MoveDestination {
  readonly questId: QuestId;
  readonly list: List;
  readonly questName: string;
  readonly taskNumber: number | null;
}

function toListItem(row: Row): {
  id: ReturnType<typeof LIST_ITEM_ID.parse>;
  text: string;
  taskNumber: number | null;
  checkedOff: boolean;
  recurring: boolean;
  cadence: Cadence;
  day: string | null;
  createdAt: Date;
} {
  return {
    id: LIST_ITEM_ID.parse(row.id),
    text: row.text,
    taskNumber: row.taskNumber,
    checkedOff: row.checkedOff,
    recurring: row.recurring,
    cadence: row.cadence,
    day: row.day,
    createdAt: row.createdAt,
  };
}

type ListItem = ReturnType<typeof toListItem> & { readonly noteCount?: number };

// The item and its current list, scoped to the quest in the address.
async function readListItem(
  user: UserId,
  questId: QuestId,
  itemId: ListItemId,
): Promise<
  | {
      readonly item: ListItem;
      readonly list: List;
    }
  | undefined
> {
  "use cache";
  await keepQuestReadToday(user, questId);
  return await withAppErrors("readListItem", async () => {
    const [row] = await getDb()
      .select({ item: LIST_ITEM_COLUMNS, list: lists })
      .from(listItems)
      .innerJoin(lists, eq(lists.id, listItems.listId))
      .where(
        and(
          eq(listItems.questId, questId),
          eq(listItems.id, itemId),
          listItemOpenTo(user),
        ),
      );
    if (row === undefined || !ITEM_LIST_TYPE.safeParse(row.list.type).success) {
      return;
    }
    return { item: toListItem(row.item), list: toList(row.list) };
  });
}

type ChangeResult = "saved" | "missing" | "invalid-text" | "unchanged";
type ForwardChange = Exclude<ListItemChange, { kind: "undo" | "redo" }>;
type RefusedChange = Exclude<ChangeResult, "saved">;
type StoredChange =
  | RefusedChange
  | { readonly after?: Row | undefined; readonly added?: Row[] };

// The list's items, with each counted checked off as the columns say, in
// their saved order; a Dates list's dates in day order before that.
function listRows(
  tx: Transaction | ReturnType<typeof getDb>,
  user: UserId,
  {
    questId,
    listId,
    lock = false,
  }: {
    readonly questId: QuestId;
    readonly listId: ListId;
    readonly lock?: boolean;
  },
  columns: ListItemColumns,
): Promise<Row[]> {
  const query = tx
    .select(columns)
    .from(listItems)
    .where(
      and(
        eq(listItems.questId, questId),
        eq(listItems.listId, listId),
        listItemOpenTo(user),
      ),
    )
    .orderBy(listItems.day, listItems.position, listItems.id);
  if (lock === true) {
    return Promise.resolve(query.for("update"));
  }
  return Promise.resolve(query);
}

// The list's items, each checked off or not at the instant now. It is read
// inside a cached read, which it keeps until the quest's next midnight.
async function readListItems(
  user: UserId,
  questId: QuestId,
  listId: ListId,
  now: Date,
): Promise<ListItem[]> {
  await keepQuestReadToday(user, questId);
  return await withAppErrors("readListItems", async () => {
    const rows = await listRows(
      getDb(),
      user,
      { questId, listId },
      listItemColumnsAt(now),
    );
    const counts = await countListItemNotes(
      user,
      questId,
      rows.map(({ id }) => id),
    );
    return rows.map((row) => {
      const noteCount = counts.get(row.id);
      if (noteCount !== undefined) {
        return { ...toListItem(row), noteCount };
      }
      return toListItem(row);
    });
  });
}

// The list's items now, by the database's clock, for the quest's page.
async function readListItemsNow(
  user: UserId,
  questId: QuestId,
  listId: ListId,
): Promise<ListItem[]> {
  "use cache";
  return await readListItems(user, questId, listId, await databaseNow());
}

interface ListWrite {
  readonly tx: Transaction;
  readonly user: UserId;
  readonly questId: QuestId;
  readonly listId: ListId;
  readonly atTop: boolean;
  readonly type: ItemListType;
}

// The quest's next count task numbers, in order, taken so no other task
// gets them.
async function takeTaskNumbers(
  { tx, questId }: ListWrite,
  count: number,
): Promise<number[]> {
  const first = await reserveTaskNumbers(tx, questId, count);
  return Array.from({ length: count }, (_, offset) => first + offset);
}

async function addItem(
  write: ListWrite,
  rows: readonly Row[],
  {
    text: draft,
    cadence,
    day: requestedDay,
  }: Extract<ForwardChange, { kind: "add" }>,
): Promise<StoredChange> {
  const { tx, user, questId, listId, type } = write;
  const text = listItemText(type).safeParse(draft).data;
  if (text === undefined) {
    return "invalid-text";
  }
  if (cadence !== undefined && rows.some((item) => sameText(item, text))) {
    return "unchanged";
  }
  let taskNumber: number | null = null;
  if (type === "task") {
    [taskNumber = null] = await takeTaskNumbers(write, 1);
  }
  // Dates on the same day stay in the order they were added.
  let position = Math.max(-1, ...rows.map((each) => each.position)) + 1;
  if (write.atTop && type !== "date") {
    position = (rows[0]?.position ?? 1) - 1;
  }
  let day: string | ReturnType<typeof questTodayOf> | null = null;
  if (type === "date") {
    day = requestedDay ?? questTodayOf(questId);
  }
  let recurringSince: ReturnType<typeof sql> | null = null;
  if (cadence !== undefined) {
    recurringSince = sql`now()`;
  }
  const [after] = await tx
    .insert(listItems)
    .values({
      questId,
      listId,
      text,
      taskNumber,
      position,
      day,
      cadence,
      recurring: cadence !== undefined,
      recurringSince,
    })
    .returning();
  if (after === undefined) {
    throw new Error("Inserting a list item returned no list item");
  }
  await recordEvents(tx, { user, questId }, "adding", [after.id]);
  return { after };
}

// The row's text becomes the first of texts, and the rest become new list
// items right after it. A new task takes the next task numbers and repeats
// as the row does, unchecked.
async function split(
  write: ListWrite,
  row: Row,
  texts: readonly string[],
): Promise<StoredChange> {
  const { tx, user, questId, listId, type } = write;
  const parts = listItemText(type).array().safeParse(texts).data;
  const [first, ...rest] = parts ?? [];
  if (first === undefined) {
    return "invalid-text";
  }
  await tx
    .update(listItems)
    .set({ text: first })
    .where(and(eq(listItems.id, row.id), listItemOpenTo(user)));
  await tx
    .update(listItems)
    .set({ position: sql`${listItems.position} + ${rest.length}::integer` })
    .where(
      and(
        eq(listItems.listId, listId),
        sql`${listItems.position} > ${row.position}::integer`,
        listItemOpenTo(user),
      ),
    );
  let numbers: readonly number[] = [];
  if (type === "task") {
    numbers = await takeTaskNumbers(write, rest.length);
  }
  const added = await tx
    .insert(listItems)
    .values(
      rest.map((text, offset) => ({
        questId,
        listId,
        text,
        taskNumber: numbers[offset] ?? null,
        position: row.position + 1 + offset,
        recurring: row.recurring,
        cadence: row.cadence,
        day: row.day,
      })),
    )
    .returning();
  await recordEvents(
    tx,
    { user, questId },
    "adding",
    added.map(({ id }) => id),
  );
  return {
    after: { ...row, text: first },
    added: added.sort((a, b) => a.position - b.position),
  };
}

function checkOffCadence(row: Row): Cadence | undefined {
  if (row.recurring) {
    return row.cadence;
  }
  return undefined;
}

async function applyExisting(
  write: ListWrite,
  { rows, row }: { readonly rows: readonly Row[]; readonly row: Row },
  change: Exclude<ForwardChange, { kind: "add" }>,
): Promise<StoredChange> {
  const { tx, user, questId, listId } = write;
  const target = and(eq(listItems.id, row.id), listItemOpenTo(user));
  switch (change.kind) {
    case "edit":
    case "date": {
      if (change.kind === "date" && write.type !== "date") {
        return "unchanged";
      }
      const text = listItemText(write.type).safeParse(change.text).data;
      if (text === undefined) {
        return "invalid-text";
      }
      if (
        text === row.text &&
        (change.kind !== "date" || change.day === row.day)
      ) {
        return "unchanged";
      }
      const update: { text: string; day?: string } = { text };
      if (change.kind === "date") {
        update.day = change.day;
      }
      await tx.update(listItems).set(update).where(target);
      return { after: { ...row, ...update } };
    }
    case "split":
      return split(write, row, change.texts);
    case "check": {
      if (write.type !== "task" || change.checkedOff === row.checkedOff) {
        return "unchanged";
      }
      if (change.checkedOff) {
        await recordCheckOff(
          tx,
          { user, questId },
          { source: String(row.taskNumber), cadence: checkOffCadence(row) },
        );
      } else {
        await takeBackEvents(tx, "checking-off", questId, [
          String(row.taskNumber),
        ]);
      }
      const [after] = await tx
        .update(listItems)
        .set({
          checkedOff: change.checkedOff,
          checkedOffOn: checkedOffOn(change),
        })
        .where(target)
        .returning();
      return { after };
    }
    case "recurring": {
      const recurring = change.cadence !== null;
      const cadence = change.cadence ?? row.cadence;
      if (
        write.type !== "task" ||
        (row.recurring === recurring && row.cadence === cadence)
      ) {
        return "unchanged";
      }
      let recurringSince: typeof row.recurringSince | ReturnType<typeof sql> =
        null;
      if (recurring) {
        recurringSince = sql`now()`;
      }
      const [after] = await tx
        .update(listItems)
        .set({ recurring, cadence, recurringSince })
        .where(target)
        .returning(LIST_ITEM_COLUMNS);
      return { after };
    }
    case "remove":
      await tx.delete(listItems).where(target);
      return {};
    case "move":
      return moveItem(write, row, change);
    case "place": {
      const position = moveBefore(
        listItems.id,
        rows.map(({ id }) => id),
        row.id,
        change.before,
      );
      if (typeof position === "string") {
        return position;
      }
      const placed = await tx
        .update(listItems)
        .set({ position })
        .where(and(eq(listItems.listId, listId), listItemOpenTo(user)))
        .returning({ id: listItems.id, position: listItems.position });
      const after = placed.find(({ id }) => id === row.id);
      return { after: { ...row, ...after } };
    }
    default: {
      const exhaustive: never = change;
      return exhaustive;
    }
  }
}

async function moveItem(
  write: ListWrite,
  row: Row,
  change: Extract<ForwardChange, { kind: "move" }>,
): Promise<StoredChange> {
  const { tx, user, questId, listId, type: from } = write;
  const destinationQuest = change.destinationQuest ?? questId;
  if (change.destination === listId) {
    return "unchanged";
  }
  const destination = await readList(
    tx,
    user,
    destinationQuest,
    change.destination,
  );
  const to = ITEM_LIST_TYPE.safeParse(destination?.type).data;
  if (to === undefined) {
    return "missing";
  }
  if (!listItemText(to).safeParse(row.text).success) {
    return "invalid-text";
  }
  const across = destinationQuest !== questId;
  // Convert out of Tasks before changing scope, and into Tasks afterward,
  // so the check-off and the next number belong to their respective quests.
  if (to !== "task" || !across) {
    await retype(tx, { user, questId }, [row], { from, to });
  }
  const [last] = await tx
    .select({ position: listItems.position })
    .from(listItems)
    .where(and(eq(listItems.listId, change.destination), listItemOpenTo(user)))
    .orderBy(desc(listItems.position))
    .limit(1);
  const relocated: Partial<typeof listItems.$inferInsert> = {};
  if (across) {
    let number: number | null = null;
    if (from === "task" && to === "task") {
      number = await reserveTaskNumbers(tx, destinationQuest, 1);
    }
    relocated.taskNumber = number;
    relocated.movedAt = await databaseNow(tx);
    await moveItemHistory(
      tx,
      { source: questId, destination: destinationQuest },
      row,
      number,
    );
  }
  let day: string | ReturnType<typeof questTodayOf> | undefined;
  if (to === "date") {
    ({ day } = change);
    if (day === undefined && from !== "date") {
      day = questTodayOf(destinationQuest);
    }
  }
  const target = and(eq(listItems.id, row.id), listItemOpenTo(user));
  let [after] = await tx
    .update(listItems)
    .set({
      ...relocated,
      day,
      questId: destinationQuest,
      listId: change.destination,
      position: (last?.position ?? -1) + 1,
    })
    .where(target)
    .returning();
  if (across && to === "task" && from !== "task") {
    await retype(tx, { user, questId: destinationQuest }, [row], { from, to });
    [after] = await tx.select().from(listItems).where(target);
  }
  return { after };
}

async function captureCheckOff(
  tx: Transaction,
  row: Row | undefined,
  change: ForwardChange,
): Promise<Inverse["checkOff"]> {
  if (
    (change.kind === "check" || change.kind === "move") &&
    row !== undefined &&
    row.taskNumber !== null
  ) {
    const event = await latestCheckOff(
      tx,
      QUEST_ID.parse(row.questId),
      row.taskNumber,
    );
    if (event !== undefined) {
      return CHECK_OFF.parse(event);
    }
  }
  return undefined;
}

type AppliedChange =
  | RefusedChange
  | { readonly inverse: Inverse; readonly after: Row | undefined };

async function applyWithInverse(
  write: ListWrite,
  rows: readonly Row[],
  change: ForwardChange,
): Promise<AppliedChange> {
  const { tx, user } = write;
  let stored: StoredChange;
  let before: Row | undefined;
  let neighbour: string | undefined;
  let notes: Awaited<ReturnType<typeof notesForItemUndo>> | undefined;
  let checkOff: Inverse["checkOff"];
  if (change.kind === "add") {
    stored = await addItem(write, rows, change);
  } else {
    const index = rows.findIndex(({ id }) => id === change.id);
    const row = rows[index];
    if (row === undefined) {
      return "missing";
    }
    before = row;
    neighbour = rows[index + 1]?.id;
    checkOff = await captureCheckOff(tx, row, change);
    if (change.kind === "move") {
      [before] = await tx
        .select()
        .from(listItems)
        .where(and(eq(listItems.id, row.id), listItemOpenTo(user)));
    }
    if (change.kind === "remove") {
      notes = await notesForItemUndo(tx, row.id);
    }
    stored = await applyExisting(write, { rows, row }, change);
  }
  if (typeof stored === "string") {
    return stored;
  }
  const { after, added } = stored;
  return {
    after,
    inverse: LIST_INVERSE.parse({
      kind: change.kind,
      before,
      after,
      added,
      neighbour,
      checkOff,
      checkOffAfter: await captureCheckOff(tx, after, change),
      notes,
    }),
  };
}

// The caller holds the acting account's key-share lock before taking any
// quest lock. Account deletion locks the account before cascading to quests.
async function changeWithin(
  tx: Transaction,
  user: UserId,
  {
    questId,
    listId,
    activeOnly = false,
    affected,
    affectedAccounts,
    atTop = false,
    checkAdded,
  }: {
    readonly questId: QuestId;
    readonly listId: ListId;
    readonly activeOnly?: boolean;
    readonly affected?: Set<QuestId>;
    readonly affectedAccounts?: Set<UserId>;
    readonly atTop?: boolean;
    readonly checkAdded?: boolean;
  },
  change: ListItemChange,
): Promise<ChangeResult> {
  let reversal: PreparedReversal | undefined;
  if (change.kind === "undo" || change.kind === "redo") {
    reversal = await prepareListReversal(tx, user, { questId, listId }, change);
  }
  const scope = [questId, ...(reversal?.quests ?? [])];
  let activeQuest = reversal?.activeQuest;
  if (change.kind === "move") {
    activeQuest = change.destinationQuest ?? questId;
    scope.push(activeQuest);
  }
  const locked = await lockListQuests(tx, user, scope);
  const quest = locked.find(({ id }) => id === questId);
  if (locked.length !== new Set(scope).size) {
    return "missing";
  }
  if (
    activeQuest !== undefined &&
    !locked.some(({ id, status }) => id === activeQuest && status === "active")
  ) {
    return "missing";
  }
  const recurringAdd = change.kind === "add" && change.cadence !== undefined;
  if (
    quest === undefined ||
    ((activeOnly === true || recurringAdd) && quest.status !== "active")
  ) {
    return "missing";
  }
  const [list] = await tx
    .select({ type: lists.type })
    .from(lists)
    .where(
      and(eq(lists.questId, questId), eq(lists.id, listId), listOpenTo(user)),
    );
  // A Zotero Collection list's references are read-only.
  const type = ITEM_LIST_TYPE.safeParse(list?.type).data;
  if (type === undefined || (recurringAdd && type !== "task")) {
    return "missing";
  }
  for (const id of scope) {
    affected?.add(id);
  }
  if (change.kind === "undo" || change.kind === "redo") {
    const result = await reverseListChange(
      tx,
      user,
      { questId, listId },
      reversal,
    );
    if (result === "saved") {
      for (const recipient of reversal?.healingRecipients ?? []) {
        affectedAccounts?.add(recipient);
      }
    }
    return result;
  }
  const rows = await listRows(
    tx,
    user,
    { questId, listId, lock: true },
    LIST_ITEM_COLUMNS,
  );
  const write: ListWrite = { tx, user, questId, listId, atTop, type };
  const applied = await applyWithInverse(write, rows, change);
  if (typeof applied === "string") {
    return applied;
  }
  await saveListInverse(tx, user, listId, applied.inverse);
  const added = applied.after;
  if (
    checkAdded === true &&
    change.kind === "add" &&
    type === "task" &&
    added !== undefined
  ) {
    // Undo reverses the check-off first, as it does for a manual check.
    const checked = await applyWithInverse(write, [added], {
      kind: "check",
      id: LIST_ITEM_ID.parse(added.id),
      checkedOff: true,
    });
    if (typeof checked !== "string") {
      await saveListInverse(tx, user, listId, checked.inverse);
    }
  }
  return "saved";
}

interface ListContents extends List {
  readonly listItems: readonly ListItem[];
}

async function listContents(
  db: ReturnType<typeof getDb>,
  user: UserId,
  questId: QuestId,
  listId: ListId,
): Promise<ListContents | undefined> {
  const list = await readList(db, user, questId, listId);
  if (list === undefined) {
    return undefined;
  }
  const rows = await listRows(db, user, { questId, listId }, LIST_ITEM_COLUMNS);
  return { ...list, listItems: rows.map(toListItem) };
}

async function readListContents(
  user: UserId,
  questId: QuestId,
  listId: ListId,
): Promise<ListContents | undefined> {
  "use cache";
  await keepQuestReadToday(user, questId);
  return await withAppErrors("readListContents", () =>
    listContents(getDb(), user, questId, listId),
  );
}

async function writeListContents(
  user: UserId,
  questId: QuestId,
  listId: ListId,
  change: ListItemChange,
): Promise<{
  readonly result: ChangeResult;
  readonly list?: ListContents | undefined;
  readonly destination?: MoveDestination | undefined;
}> {
  const affected = new Set([questId]);
  const affectedAccounts = new Set([user]);
  const written = await withAppErrors("writeListContents", () =>
    inTransaction(async (tx) => {
      let result: ChangeResult = "missing";
      if (await lockAccountForWrite(tx, user)) {
        result = await changeWithin(
          tx,
          user,
          { questId, listId, affected, affectedAccounts },
          change,
        );
      }
      if (result !== "saved") {
        return { result };
      }
      const list = await listContents(tx, user, questId, listId);
      if (change.kind === "move") {
        const destinationQuest = change.destinationQuest ?? questId;
        const target = await readList(
          tx,
          user,
          destinationQuest,
          change.destination,
        );
        const [quest] = await tx
          .select({ name: quests.name })
          .from(quests)
          .where(eq(quests.id, destinationQuest));
        const [item] = await tx
          .select({ taskNumber: listItems.taskNumber })
          .from(listItems)
          .where(and(eq(listItems.id, change.id), listItemOpenTo(user)));
        if (target !== undefined && quest !== undefined && item !== undefined) {
          return {
            result,
            list,
            destination: {
              questId: destinationQuest,
              list: target,
              questName: quest.name,
              taskNumber: item.taskNumber,
            },
          };
        }
      }
      return { result, list };
    }),
  );
  expireReads({ accounts: [...affectedAccounts], quests: [...affected] });
  return written;
}

// Adds to a list of an active quest, at the top, as quick add does. A task
// added checked off is then checked off as its own list change, as if
// checked off in its list; checkedOff means nothing for other list items.
async function quickAdd(
  user: UserId,
  target: { readonly questId: QuestId; readonly listId: ListId },
  {
    text,
    day,
    checkedOff,
  }: {
    readonly text: string;
    readonly day?: string | undefined;
    readonly checkedOff?: boolean | undefined;
  },
): Promise<ChangeResult> {
  const within = {
    ...target,
    activeOnly: true,
    atTop: true,
    checkAdded: checkedOff === true,
  };
  const result = await withAppErrors("quickAdd", () =>
    inTransaction(async (tx) => {
      if (!(await lockAccountForWrite(tx, user))) {
        return "missing";
      }
      return changeWithin(tx, user, within, {
        kind: "add",
        text,
        day,
      });
    }),
  );
  expireReads({ accounts: [user], quests: [target.questId] });
  return result;
}

export type { ListItem };
export {
  changeWithin,
  quickAdd,
  readListContents,
  readListItem,
  readListItems,
  readListItemsNow,
  writeListContents,
};
