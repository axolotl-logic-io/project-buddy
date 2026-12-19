import { and, eq, sql } from "drizzle-orm";
import type { PgUpdateSetSource } from "drizzle-orm/pg-core";
import { lockAccountForWrite } from "@/server/infrastructure/db/account-write-lock.ts";
import {
  inTransaction,
  type Transaction,
} from "@/server/infrastructure/db/client.ts";
import { databaseNow } from "@/server/infrastructure/db/database-clock.ts";
import {
  checkedOffOn,
  grimoireTodayOf,
  SPELL_COLUMNS,
} from "@/server/infrastructure/db/grimoire-today.ts";
import { lockPassageGrimoires } from "@/server/infrastructure/db/grimoire-write-lock.ts";
import { moveBefore } from "@/server/infrastructure/db/move-before.ts";
import {
  passageOpenTo,
  spellOpenTo,
} from "@/server/infrastructure/db/owner-scope.ts";
import { expireReads } from "@/server/infrastructure/db/read-cache.ts";
import {
  passages,
  spells,
} from "@/server/infrastructure/db/tables/passages.ts";
import { withAppErrors } from "@/server/infrastructure/errors/to-app-error.ts";
import { readPassage } from "@/server/reads/passages/passage-reads.ts";
import { passageRows } from "@/server/reads/passages/spell-reads.ts";
import {
  latestCheckOff,
  recordCheckOff,
  recordEvents,
  takeBackEvents,
} from "@/server/writes/experience/experience-store.ts";
import {
  GRIMOIRE_ID,
  type GrimoireId,
  type UserId,
} from "@/shared/domain/ids.ts";
import {
  type PassageId,
  SPELL_PASSAGE_KIND,
  type SpellPassageKind,
  sameText,
  spellText,
} from "@/shared/domain/passages/passage.ts";
import {
  SPELL_ID,
  type SpellChange,
  type SpellId,
} from "@/shared/domain/passages/spell.ts";
import type { Cadence } from "@/shared/domain/streaks/streaks.ts";
import { convertSpells } from "./convert-spells.ts";
import {
  insertionPosition,
  insertSplitParts,
  moveItemHistory,
  reserveTaskNumbers,
} from "./passage-moves.ts";
import {
  CHECK_OFF,
  type Inverse,
  PASSAGE_INVERSE,
  type PreparedReversal,
  preparePassageReversal,
  reversePassageChange,
  savePassageInverse,
} from "./passage-undo.ts";

type Row = typeof spells.$inferSelect;
type WriteRow = Row & { readonly savedCheckedOff: boolean };

type RefusedChange = "missing" | "invalid-text" | "unchanged";
type ForwardChange = Exclude<SpellChange, { kind: "undo" | "redo" }>;
type StoredChange =
  | RefusedChange
  | { readonly after?: Row | undefined; readonly added?: Row[] };

interface PassageWrite {
  readonly tx: Transaction;
  readonly user: UserId;
  readonly questId: GrimoireId;
  readonly listId: PassageId;
  readonly atTop: boolean;
  readonly type: SpellPassageKind;
}

async function addItem(
  write: PassageWrite,
  rows: readonly Row[],
  {
    text: draft,
    cadence,
    day: requestedDay,
  }: Extract<ForwardChange, { kind: "add" }>,
): Promise<StoredChange> {
  const { tx, user, questId, listId, type } = write;
  const text = spellText(type).safeParse(draft).data;
  if (text === undefined) {
    return "invalid-text";
  }
  if (cadence !== undefined && rows.some((item) => sameText(item, text))) {
    return "unchanged";
  }
  let taskNumber: number | null = null;
  if (type === "task") {
    taskNumber = await reserveTaskNumbers(tx, questId, 1);
  }
  // Dates on the same day stay in the order they were added.
  let position = Math.max(-1, ...rows.map((each) => each.position)) + 1;
  if (write.atTop && type !== "date") {
    position = (rows[0]?.position ?? 1) - 1;
  }
  let day: string | ReturnType<typeof grimoireTodayOf> | null = null;
  if (type === "date") {
    day = requestedDay ?? grimoireTodayOf(questId);
  }
  let recurringSince: ReturnType<typeof sql> | null = null;
  if (cadence !== undefined) {
    recurringSince = sql`now()`;
  }
  const [after] = await tx
    .insert(spells)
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
  write: PassageWrite,
  row: Row,
  texts: readonly string[],
): Promise<StoredChange> {
  const { tx, user, questId, listId, type } = write;
  const parts = spellText(type).array().safeParse(texts).data;
  const [first, ...rest] = parts ?? [];
  if (first === undefined) {
    return "invalid-text";
  }
  await tx
    .update(spells)
    .set({ text: first })
    .where(and(eq(spells.id, row.id), spellOpenTo(user)));
  let firstNumber: number | undefined;
  if (type === "task") {
    firstNumber = await reserveTaskNumbers(tx, questId, rest.length);
  }
  const added = await insertSplitParts(
    tx,
    user,
    row,
    rest.map((text, offset) => {
      let taskNumber: number | null = null;
      if (firstNumber !== undefined) {
        taskNumber = firstNumber + offset;
      }
      return {
        questId,
        listId,
        text,
        taskNumber,
        recurring: row.recurring,
        cadence: row.cadence,
        day: row.day,
      };
    }),
  );
  await recordEvents(
    tx,
    { user, questId },
    "adding",
    added.map(({ id }) => id),
  );
  return {
    after: { ...row, text: first },
    added,
  };
}

function checkOffCadence(row: Row): Cadence | undefined {
  if (row.recurring) {
    return row.cadence;
  }
  return undefined;
}

function cadenceUpdate(
  row: Row,
  requested: Cadence | null | undefined,
): PgUpdateSetSource<typeof spells> | undefined {
  if (requested === undefined) {
    return;
  }
  const recurring = requested !== null;
  const cadence = requested ?? row.cadence;
  if (row.recurring === recurring && row.cadence === cadence) {
    return;
  }
  let recurringSince: ReturnType<typeof sql> | null = null;
  if (recurring) {
    recurringSince = sql`now()`;
  }
  return { recurring, cadence, recurringSince };
}

async function applyExisting(
  write: PassageWrite,
  { rows, row }: { readonly rows: readonly Row[]; readonly row: Row },
  change: Exclude<ForwardChange, { kind: "add" }>,
): Promise<StoredChange> {
  const { tx, user, questId, listId } = write;
  const target = and(eq(spells.id, row.id), spellOpenTo(user));
  let update: PgUpdateSetSource<typeof spells>;
  switch (change.kind) {
    case "edit":
    case "date": {
      if (change.kind === "date" && write.type !== "date") {
        return "unchanged";
      }
      const text = spellText(write.type).safeParse(change.text).data;
      if (text === undefined) {
        return "invalid-text";
      }
      if (change.kind === "date") {
        if (text === row.text && change.day === row.day) {
          return "unchanged";
        }
        update = { text, day: change.day };
      } else {
        const recurrence = cadenceUpdate(row, change.cadence);
        if (text === row.text && recurrence === undefined) {
          return "unchanged";
        }
        update = { text, ...recurrence };
      }
      break;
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
      update = {
        checkedOff: change.checkedOff,
        checkedOffOn: checkedOffOn(change),
      };
      break;
    }
    case "remove":
      await tx.delete(spells).where(target);
      return {};
    case "move":
      return moveItem(write, row, change);
    case "place": {
      const position = moveBefore(
        spells.id,
        rows.map(({ id }) => id),
        row.id,
        change.before,
      );
      if (typeof position === "string") {
        return position;
      }
      const placed = await tx
        .update(spells)
        .set({ position })
        .where(and(eq(spells.listId, listId), spellOpenTo(user)))
        .returning({ id: spells.id, position: spells.position });
      const after = placed.find(({ id }) => id === row.id);
      return { after: { ...row, ...after } };
    }
    default: {
      const exhaustive: never = change;
      return exhaustive;
    }
  }
  const [after] = await tx
    .update(spells)
    .set(update)
    .where(target)
    .returning(SPELL_COLUMNS);
  return { after };
}

async function moveItem(
  write: PassageWrite,
  row: Row,
  change: Extract<ForwardChange, { kind: "move" }>,
): Promise<StoredChange> {
  const { tx, user, questId, listId, type: from } = write;
  const destinationGrimoire = change.destinationGrimoire ?? questId;
  if (change.destination === listId) {
    return "unchanged";
  }
  const destination = await readPassage(
    tx,
    user,
    destinationGrimoire,
    change.destination,
  );
  const to = SPELL_PASSAGE_KIND.safeParse(destination?.type).data;
  if (to === undefined) {
    return "missing";
  }
  if (!spellText(to).safeParse(row.text).success) {
    return "invalid-text";
  }
  const across = destinationGrimoire !== questId;
  // Convert out of Tasks before changing scope, and into Tasks afterward,
  // so the check-off and the next number belong to their respective quests.
  if (to !== "task" || !across) {
    await convertSpells(tx, { user, questId }, [row], { from, to });
  }
  const relocated: Partial<typeof spells.$inferInsert> = {};
  if (across) {
    let number: number | null = null;
    if (from === "task" && to === "task") {
      number = await reserveTaskNumbers(tx, destinationGrimoire, 1);
    }
    relocated.taskNumber = number;
    relocated.movedAt = await databaseNow(tx);
    await moveItemHistory(
      tx,
      { source: questId, destination: destinationGrimoire },
      row,
      number,
    );
  }
  let day: string | ReturnType<typeof grimoireTodayOf> | undefined;
  if (to === "date") {
    ({ day } = change);
    if (day === undefined && from !== "date") {
      day = grimoireTodayOf(destinationGrimoire);
    }
  }
  const target = and(eq(spells.id, row.id), spellOpenTo(user));
  let [after] = await tx
    .update(spells)
    .set({
      ...relocated,
      day,
      questId: destinationGrimoire,
      listId: change.destination,
      position: await insertionPosition(tx, user, change.destination),
    })
    .where(target)
    .returning();
  if (across && to === "task" && from !== "task") {
    await convertSpells(tx, { user, questId: destinationGrimoire }, [row], {
      from,
      to,
    });
    [after] = await tx.select().from(spells).where(target);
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
      GRIMOIRE_ID.parse(row.questId),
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
  write: PassageWrite,
  rows: readonly WriteRow[],
  change: ForwardChange,
): Promise<AppliedChange> {
  const { tx } = write;
  let stored: StoredChange;
  let before: Row | undefined;
  let neighbour: string | undefined;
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
      before = { ...row, checkedOff: row.savedCheckedOff };
    }
    stored = await applyExisting(write, { rows, row }, change);
  }
  if (typeof stored === "string") {
    return stored;
  }
  const { after, added } = stored;
  return {
    after,
    inverse: PASSAGE_INVERSE.parse({
      kind: change.kind,
      before,
      after,
      added,
      neighbour,
      checkOff,
      checkOffAfter: await captureCheckOff(tx, after, change),
    }),
  };
}

interface QuickAddWrite {
  readonly kind: "quick-add";
  readonly text: string;
  readonly day?: string | undefined;
  readonly checkedOff?: boolean | undefined;
}

// The caller holds the acting account's key-share lock before taking any
// quest lock. Account deletion locks the account before cascading to quests.
async function changeWithin(
  tx: Transaction,
  user: UserId,
  {
    questId,
    listId,
    affected,
    affectedAccounts,
  }: {
    readonly questId: GrimoireId;
    readonly listId: PassageId;
    readonly affected?: Set<GrimoireId>;
    readonly affectedAccounts?: Set<UserId>;
  },
  operation: SpellChange | QuickAddWrite,
): Promise<number | RefusedChange> {
  const quickAdd = operation.kind === "quick-add";
  let change: SpellChange;
  if (quickAdd) {
    change = { kind: "add", text: operation.text, day: operation.day };
  } else {
    change = operation;
  }
  let reversal: PreparedReversal | undefined;
  if (change.kind === "undo" || change.kind === "redo") {
    reversal = await preparePassageReversal(
      tx,
      user,
      { questId, listId },
      change,
    );
  }
  const scope = [questId, ...(reversal?.quests ?? [])];
  let activeGrimoire = reversal?.activeGrimoire;
  if (change.kind === "move") {
    activeGrimoire = change.destinationGrimoire ?? questId;
    scope.push(activeGrimoire);
  }
  const locked = await lockPassageGrimoires(tx, user, scope);
  const quest = locked.find(({ id }) => id === questId);
  if (locked.length !== new Set(scope).size) {
    return "missing";
  }
  if (
    activeGrimoire !== undefined &&
    !locked.some(
      ({ id, status }) => id === activeGrimoire && status === "active",
    )
  ) {
    return "missing";
  }
  const taskCadence =
    (change.kind === "add" || change.kind === "edit") &&
    change.cadence !== undefined;
  if (
    quest === undefined ||
    ((quickAdd || taskCadence) && quest.status !== "active")
  ) {
    return "missing";
  }
  const [list] = await tx
    .select({ type: passages.type })
    .from(passages)
    .where(
      and(
        eq(passages.questId, questId),
        eq(passages.id, listId),
        passageOpenTo(user),
      ),
    );
  // A Zotero Collection list's references are read-only.
  const type = SPELL_PASSAGE_KIND.safeParse(list?.type).data;
  if (type === undefined || (taskCadence && type !== "task")) {
    return "missing";
  }
  for (const id of scope) {
    affected?.add(id);
  }
  if (change.kind === "undo" || change.kind === "redo") {
    const result = await reversePassageChange(
      tx,
      user,
      { questId, listId },
      reversal,
    );
    if (typeof result === "number") {
      for (const recipient of reversal?.healingRecipients ?? []) {
        affectedAccounts?.add(recipient);
      }
    }
    return result;
  }
  let itemId: SpellId | undefined;
  if (
    change.kind !== "add" &&
    change.kind !== "place" &&
    change.kind !== "remove" &&
    change.kind !== "move"
  ) {
    itemId = change.id;
  }
  const rows = await passageRows(
    tx,
    user,
    { questId, listId, lock: true, itemId },
    SPELL_COLUMNS,
  );
  const write: PassageWrite = {
    tx,
    user,
    questId,
    listId,
    atTop: quickAdd,
    type,
  };
  const applied = await applyWithInverse(write, rows, change);
  if (typeof applied === "string") {
    return applied;
  }
  const version = await savePassageInverse(tx, user, listId, applied.inverse);
  const added = applied.after;
  if (
    quickAdd &&
    operation.checkedOff === true &&
    type === "task" &&
    added !== undefined
  ) {
    // Undo reverses the check-off first, as it does for a manual check.
    const checked = await applyWithInverse(
      write,
      [{ ...added, savedCheckedOff: added.checkedOff }],
      {
        kind: "check",
        id: SPELL_ID.parse(added.id),
        checkedOff: true,
      },
    );
    if (typeof checked !== "string") {
      return savePassageInverse(tx, user, listId, checked.inverse);
    }
  }
  return version;
}

type PassageWriteResult =
  | { readonly result: RefusedChange }
  | {
      readonly result: "saved";
      readonly version: number;
    };

async function writePassageContents(
  user: UserId,
  questId: GrimoireId,
  listId: PassageId,
  change: SpellChange | QuickAddWrite,
): Promise<PassageWriteResult> {
  const affected = new Set([questId]);
  const affectedAccounts = new Set([user]);
  const written = await withAppErrors("writeListContents", () =>
    inTransaction(async (tx): Promise<PassageWriteResult> => {
      if (!(await lockAccountForWrite(tx, user))) {
        return { result: "missing" };
      }
      const version = await changeWithin(
        tx,
        user,
        { questId, listId, affected, affectedAccounts },
        change,
      );
      if (typeof version !== "number") {
        return { result: version };
      }
      return { result: "saved", version };
    }),
  );
  expireReads({ accounts: [...affectedAccounts], quests: [...affected] });
  return written;
}

export { changeWithin, writePassageContents };
