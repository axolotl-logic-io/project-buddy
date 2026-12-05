import { and, eq, inArray, sql } from "drizzle-orm";
import {
  listItemOpenTo,
  listOpenTo,
  questOpenTo,
} from "@/accounts/owner-scope.ts";
import { lockAccountForWrite } from "@/accounts/users-store.ts";
import { getDb, inTransaction, type Transaction } from "@/db/client.ts";
import { databaseNow } from "@/db/database-clock.ts";
import { moveBefore } from "@/db/move-before.ts";
import { expireReads } from "@/db/read-cache.ts";
import { listChanges } from "@/db/tables/list-changes.ts";
import { listItems, lists } from "@/db/tables/lists.ts";
import { quests } from "@/db/tables/quests.ts";
import { withAppErrors } from "@/errors/to-app-error.ts";
import {
  latestCheckOff,
  recordEvents,
  takeBackEvents,
} from "@/experience/experience-store.ts";
import type { QuestId, UserId } from "@/ids.ts";
import { keepQuestReadToday } from "@/quests/quest-reads.ts";
import type { Cadence } from "@/streaks/streaks.ts";
import {
  ITEM_LIST_TYPE,
  type ItemListType,
  LIST_ID,
  type ListId,
  listItemText,
  sameText,
} from "./list.ts";
import { LIST_ITEM_ID, type ListItemChange } from "./list-item.ts";
import { type List, readList } from "./list-store.ts";
import {
  CHECK_OFF,
  type Inverse,
  LIST_INVERSE,
  type PreparedUndo,
  prepareListUndo,
  undoListChange,
} from "./list-undo.ts";
import {
  CHECKED_OFF_NOW,
  checkedOffOn,
  LIST_ITEM_COLUMNS,
  type ListItemColumns,
  listItemColumnsAt,
  questTodayOf,
} from "./quest-today.ts";
import { retype } from "./retype.ts";

type Row = typeof listItems.$inferSelect;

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

type ListItem = ReturnType<typeof toListItem>;

type ChangeResult = "saved" | "missing" | "invalid-text" | "unchanged";
type ForwardChange = Exclude<ListItemChange, { kind: "undo" }>;

// The list's items, with each counted checked off as the columns say, in
// their saved order; a Dates list's dates in day order before that.
function listRows(
  tx: Transaction | ReturnType<typeof getDb>,
  user: UserId,
  { questId, listId }: { readonly questId: QuestId; readonly listId: ListId },
  columns: ListItemColumns,
): Promise<Row[]> {
  return Promise.resolve(
    tx
      .select(columns)
      .from(listItems)
      .where(
        and(
          eq(listItems.questId, questId),
          eq(listItems.listId, listId),
          listItemOpenTo(user),
        ),
      )
      .orderBy(listItems.day, listItems.position, listItems.id),
  );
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
  return await withAppErrors("readListItems", async () =>
    (
      await listRows(getDb(), user, { questId, listId }, listItemColumnsAt(now))
    ).map(toListItem),
  );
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
  readonly nextTaskNumber: number;
  readonly atTop: boolean;
  readonly type: ItemListType;
}

// The quest's next count task numbers, in order, taken so no other task
// gets them.
async function takeTaskNumbers(
  { tx, user, questId, nextTaskNumber }: ListWrite,
  count: number,
): Promise<number[]> {
  await tx
    .update(quests)
    .set({ nextTaskNumber: nextTaskNumber + count })
    .where(and(eq(quests.id, questId), questOpenTo(user)));
  return Array.from({ length: count }, (_, offset) => nextTaskNumber + offset);
}

async function applyChange(
  write: ListWrite,
  rows: readonly Row[],
  change: ForwardChange,
  index: number,
): Promise<ChangeResult> {
  const { tx, user, questId, listId, type } = write;
  if (change.kind === "add") {
    const text = listItemText(type).safeParse(change.text).data;
    if (text === undefined) {
      return "invalid-text";
    }
    const { cadence } = change;
    if (cadence !== undefined && rows.some((item) => sameText(item, text))) {
      return "unchanged";
    }
    let taskNumber: number | null = null;
    if (type === "task") {
      [taskNumber = null] = await takeTaskNumbers(write, 1);
    }
    // A Dates list keeps its dates in day order, and those on one day in
    // the order they were added.
    let position = Math.max(-1, ...rows.map((each) => each.position)) + 1;
    if (write.atTop && type !== "date") {
      position = (rows[0]?.position ?? 1) - 1;
    }
    let day: string | ReturnType<typeof questTodayOf> | null = null;
    if (type === "date") {
      day = change.day ?? questTodayOf(questId);
    }
    let recurringSince: ReturnType<typeof sql> | null = null;
    if (cadence !== undefined) {
      recurringSince = sql`now()`;
    }
    const [added] = await tx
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
      .returning({ id: listItems.id });
    if (added === undefined) {
      throw new Error("Inserting a list item returned no list item");
    }
    await recordEvents(tx, { user, questId }, "adding", [added.id]);
    return "saved";
  }
  const row = rows[index];
  if (row === undefined) {
    return "missing";
  }
  return applyExisting(write, { rows, row }, change);
}

// The row's text becomes the first of texts, and the rest become new list
// items right after it. A new task takes the next task numbers and repeats
// as the row does, unchecked.
async function split(
  write: ListWrite,
  row: Row,
  texts: readonly string[],
): Promise<"saved" | "invalid-text"> {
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
    .returning({ id: listItems.id });
  await recordEvents(
    tx,
    { user, questId },
    "adding",
    added.map(({ id }) => id),
  );
  return "saved";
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
): Promise<ChangeResult> {
  const { tx, user, questId, listId } = write;
  const target = and(eq(listItems.id, row.id), listItemOpenTo(user));
  switch (change.kind) {
    case "edit": {
      const text = listItemText(write.type).safeParse(change.text).data;
      if (text === undefined) {
        return "invalid-text";
      }
      if (text === row.text) {
        return "unchanged";
      }
      await tx.update(listItems).set({ text }).where(target);
      return "saved";
    }
    case "date": {
      if (write.type !== "date") {
        return "unchanged";
      }
      const text = listItemText(write.type).safeParse(change.text).data;
      if (text === undefined) {
        return "invalid-text";
      }
      if (text === row.text && change.day === row.day) {
        return "unchanged";
      }
      await tx.update(listItems).set({ text, day: change.day }).where(target);
      return "saved";
    }
    case "split":
      return split(write, row, change.texts);
    case "check":
      if (write.type !== "task" || change.checkedOff === row.checkedOff) {
        return "unchanged";
      }
      if (change.checkedOff) {
        await recordEvents(
          tx,
          { user, questId, checkOffCadence: checkOffCadence(row) },
          "checking-off",
          [String(row.taskNumber)],
        );
      } else {
        await takeBackEvents(tx, "checking-off", questId, [
          String(row.taskNumber),
        ]);
      }
      await tx
        .update(listItems)
        .set({
          checkedOff: change.checkedOff,
          checkedOffOn: checkedOffOn(change),
        })
        .where(target);
      return "saved";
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
      await tx
        .update(listItems)
        .set({ recurring, cadence, recurringSince })
        .where(target);
      return "saved";
    }
    case "remove":
      await tx.delete(listItems).where(target);
      return "saved";
    case "move": {
      if (change.destination === listId) {
        return "unchanged";
      }
      const [destination] = await tx
        .select({ type: lists.type })
        .from(lists)
        .where(
          and(
            eq(lists.id, change.destination),
            eq(lists.questId, questId),
            listOpenTo(user),
          ),
        );
      // A Zotero Collection list takes no list items.
      const to = ITEM_LIST_TYPE.safeParse(destination?.type).data;
      if (to === undefined) {
        return "missing";
      }
      const retyped = await retype(tx, { user, questId }, [row], {
        from: write.type,
        to,
      });
      if (retyped !== "saved") {
        return retyped;
      }
      const destinationRows = await listRows(
        tx,
        user,
        { questId, listId: change.destination },
        LIST_ITEM_COLUMNS,
      );
      let day: { readonly day?: string } = {};
      if (to === "date" && change.day !== undefined) {
        day = { day: change.day };
      }
      await tx
        .update(listItems)
        .set({
          listId: change.destination,
          position:
            Math.max(-1, ...destinationRows.map(({ position }) => position)) +
            1,
          ...day,
        })
        .where(target);
      return "saved";
    }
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
      await tx
        .update(listItems)
        .set({ position })
        .where(and(eq(listItems.listId, listId), listItemOpenTo(user)));
      return "saved";
    }
    default: {
      const exhaustive: never = change;
      return exhaustive;
    }
  }
}

async function captureCheckOff(
  tx: Transaction,
  questId: QuestId,
  row: Row | undefined,
  change: ForwardChange,
): Promise<Inverse["checkOff"]> {
  if (
    (change.kind === "check" || change.kind === "move") &&
    row !== undefined &&
    row.taskNumber !== null
  ) {
    const event = await latestCheckOff(tx, questId, row.taskNumber);
    if (event !== undefined) {
      return CHECK_OFF.parse(event);
    }
  }
  return undefined;
}

async function captureBeforeChange(
  write: ListWrite,
  rows: readonly Row[],
  change: ForwardChange,
): Promise<{
  readonly index: number;
  readonly before: Row | undefined;
  readonly neighbour: string | undefined;
  readonly checkOff: Inverse["checkOff"];
}> {
  let index = -1;
  let neighbour: string | undefined;
  if (change.kind !== "add") {
    index = rows.findIndex(({ id }) => id === change.id);
    if (index >= 0) {
      neighbour = rows[index + 1]?.id;
    }
  }
  const before = rows[index];
  // Check-off and move can change the event that undo needs to restore.
  const checkOff = await captureCheckOff(
    write.tx,
    write.questId,
    before,
    change,
  );
  return { index, before, neighbour, checkOff };
}

async function inverseFor(
  write: ListWrite,
  rows: readonly Row[],
  change: ForwardChange,
): Promise<{ readonly result: ChangeResult; readonly inverse?: Inverse }> {
  const { tx, user, questId, listId } = write;
  const { index, before, neighbour, checkOff } = await captureBeforeChange(
    write,
    rows,
    change,
  );
  const result = await applyChange(write, rows, change, index);
  if (result !== "saved") {
    return { result };
  }
  let destination = listId;
  if (change.kind === "move") {
    ({ destination } = change);
  }
  const saved = await listRows(
    tx,
    user,
    { questId, listId: destination },
    LIST_ITEM_COLUMNS,
  );
  const previous = new Set(rows.map(({ id }) => id));
  const added = saved.filter(({ id }) => !previous.has(id));
  let after = saved.find(({ id }) => id === before?.id);
  if (change.kind === "add") {
    [after] = added;
  }
  let parts: Row[] | undefined;
  if (change.kind === "split") {
    parts = added;
  }
  const checkOffAfter = await captureCheckOff(tx, questId, after, change);
  return {
    result,
    inverse: LIST_INVERSE.parse({
      kind: change.kind,
      before,
      after,
      added: parts,
      neighbour,
      checkOff,
      checkOffAfter,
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
    atTop = false,
  }: {
    readonly questId: QuestId;
    readonly listId: ListId;
    readonly activeOnly?: boolean;
    readonly atTop?: boolean;
  },
  change: ListItemChange,
): Promise<ChangeResult> {
  let undo: PreparedUndo | undefined;
  if (change.kind === "undo") {
    undo = await prepareListUndo(tx, user, { questId, listId }, change.version);
  }
  const [quest] = await tx
    .select({
      nextTaskNumber: quests.nextTaskNumber,
      status: quests.status,
    })
    .from(quests)
    .where(and(eq(quests.id, questId), questOpenTo(user)))
    .for("update");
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
  if (change.kind === "undo") {
    return undoListChange(tx, user, { questId, listId }, undo);
  }
  const rows = await listRows(tx, user, { questId, listId }, LIST_ITEM_COLUMNS);
  const { result, inverse } = await inverseFor(
    {
      tx,
      user,
      questId,
      listId,
      atTop,
      nextTaskNumber: quest.nextTaskNumber,
      type,
    },
    rows,
    change,
  );
  if (inverse !== undefined) {
    const changed = [listId];
    if (change.kind === "move") {
      changed.push(change.destination);
    }
    const versions = await tx
      .update(lists)
      .set({ version: sql`${lists.version} + 1` })
      .where(and(inArray(lists.id, changed), listOpenTo(user)))
      .returning({ listId: lists.id, version: lists.version });
    await tx
      .insert(listChanges)
      .values(versions.map((version) => ({ ...version, inverse })));
  }
  return result;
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
}> {
  const written = await withAppErrors("writeListContents", () =>
    inTransaction(async (tx) => {
      let result: ChangeResult = "missing";
      if (await lockAccountForWrite(tx, user)) {
        result = await changeWithin(tx, user, { questId, listId }, change);
      }
      if (result !== "saved") {
        return { result };
      }
      return { result, list: await listContents(tx, user, questId, listId) };
    }),
  );
  expireReads({ accounts: [user], quests: [questId] });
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
  const within = { ...target, activeOnly: true, atTop: true };
  const result = await withAppErrors("quickAdd", () =>
    inTransaction(async (tx) => {
      if (!(await lockAccountForWrite(tx, user))) {
        return "missing";
      }
      const added = await changeWithin(tx, user, within, {
        kind: "add",
        text,
        day,
      });
      if (added !== "saved" || checkedOff !== true) {
        return added;
      }
      const task = await newestTask(tx, user, target);
      if (task !== undefined) {
        await changeWithin(tx, user, within, {
          kind: "check",
          id: task,
          checkedOff: true,
        });
      }
      return added;
    }),
  );
  expireReads({ accounts: [user], quests: [target.questId] });
  return result;
}

// The list's task with the quest's last task number taken, if it is in the
// list: the task just added, while the transaction holds the quest's lock.
async function newestTask(
  tx: Transaction,
  user: UserId,
  { questId, listId }: { readonly questId: QuestId; readonly listId: ListId },
): Promise<ReturnType<typeof LIST_ITEM_ID.parse> | undefined> {
  const [task] = await tx
    .select({ id: listItems.id })
    .from(listItems)
    .innerJoin(quests, eq(quests.id, listItems.questId))
    .where(
      and(
        eq(listItems.questId, questId),
        eq(listItems.listId, listId),
        sql`${listItems.taskNumber} = ${quests.nextTaskNumber} - 1`,
        listItemOpenTo(user),
      ),
    );
  return LIST_ITEM_ID.safeParse(task?.id).data;
}

// An open task with the list it is in.
interface OpenTask extends ListItem {
  readonly listId: ListId;
}

// The quest's next tasks, up to count of them: its open tasks, taking its
// task lists in order and each list's tasks in their saved order. The first
// is the quest's next task.
async function readNextTasks(
  user: UserId,
  questId: QuestId,
  count: number,
): Promise<OpenTask[]> {
  "use cache";
  await keepQuestReadToday(user, questId);
  return await withAppErrors("readNextTasks", async () => {
    const rows = await getDb()
      .select({ item: LIST_ITEM_COLUMNS })
      .from(listItems)
      .innerJoin(lists, eq(lists.id, listItems.listId))
      .where(
        and(
          eq(listItems.questId, questId),
          listItemOpenTo(user),
          listOpenTo(user),
          eq(lists.type, "task"),
          sql`not ${CHECKED_OFF_NOW}`,
        ),
      )
      .orderBy(lists.position, listItems.position, listItems.id)
      .limit(count);
    return rows.map(({ item }) => ({
      ...toListItem(item),
      listId: LIST_ID.parse(item.listId),
    }));
  });
}

export type { ListItem, OpenTask };
export {
  changeWithin,
  quickAdd,
  readListContents,
  readListItems,
  readListItemsNow,
  readNextTasks,
  writeListContents,
};
