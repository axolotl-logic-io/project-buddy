import { and, eq, getTableColumns, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import { lockAccountForWrite } from "@/server/infrastructure/db/account-write-lock.ts";
import type { Transaction } from "@/server/infrastructure/db/client.ts";
import { SPELL_COLUMNS } from "@/server/infrastructure/db/grimoire-today.ts";
import {
  passageChangeOpenTo,
  passageOpenTo,
  spellOpenTo,
} from "@/server/infrastructure/db/owner-scope.ts";
import {
  events,
  sharedHealing,
} from "@/server/infrastructure/db/tables/events.ts";
import { passageChanges } from "@/server/infrastructure/db/tables/passage-changes.ts";
import {
  passages,
  spells,
} from "@/server/infrastructure/db/tables/passages.ts";
import { users } from "@/server/infrastructure/db/tables/users.ts";
import {
  GRIMOIRE_ID,
  type GrimoireId,
  USER_ID,
  type UserId,
} from "@/shared/domain/ids.ts";
import type { PassageId } from "@/shared/domain/passages/passage.ts";
import { SPELL_ID, type SpellId } from "@/shared/domain/passages/spell.ts";
import {
  SAVED_INSTANT,
  SPELL_RECORD,
} from "@/shared/domain/passages/spell-record.ts";
import { CADENCES } from "@/shared/domain/streaks/streaks.ts";
import {
  insertionPosition,
  insertSplitParts,
  moveItemHistory,
  nextItem,
} from "./passage-moves.ts";

const CHECK_OFF = z.object({
  id: z.guid(),
  userId: USER_ID,
  questId: GRIMOIRE_ID,
  event: z.literal("checking-off"),
  source: z.string(),
  gainedAt: SAVED_INSTANT,
  recordedAt: SAVED_INSTANT.optional(),
  checkOffCadence: z.enum(CADENCES).nullable().optional(),
  earnedQuestId: GRIMOIRE_ID.nullable().optional(),
  earnedSource: z.string().nullable().optional(),
  checkOffDay: z.iso.date().nullable().optional(),
  recipients: z.array(USER_ID).optional(),
});

const PASSAGE_INVERSE = z.object({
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
  before: SPELL_RECORD.optional(),
  after: SPELL_RECORD.optional(),
  // The list items a split added after the item it split.
  added: z.array(SPELL_RECORD).optional(),
  neighbour: SPELL_ID.optional(),
  checkOff: CHECK_OFF.optional(),
  checkOffAfter: CHECK_OFF.optional(),
});

type Inverse = z.infer<typeof PASSAGE_INVERSE>;
type SavedRow = z.infer<typeof SPELL_RECORD>;
type Row = typeof spells.$inferSelect;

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

// Whether a spell still has the content and task state saved for reversal.
function sameSpell(current: Row, saved: SavedRow): boolean {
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
  const parts = and(inArray(spells.id, ids), spellOpenTo(user));
  const present = await tx.select(SPELL_COLUMNS).from(spells).where(parts);
  const unchanged = added.every((part) =>
    present.some((row) => row.id === part.id && sameSpell(row, part)),
  );
  if (!unchanged) {
    return false;
  }
  await tx.delete(spells).where(parts);
  return true;
}

async function reverseExisting(
  scope: Scope,
  inverse: Inverse,
  rows: ExistingRows,
): Promise<number | undefined> {
  const { tx, user } = scope;
  const { current, before, after } = rows;
  const target = and(eq(spells.id, current.id), spellOpenTo(user));
  let update: Partial<typeof spells.$inferInsert>;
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
  await tx.update(spells).set(update).where(target);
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
): Promise<Inverse | undefined> {
  const { tx, user } = scope;
  const { before, after } = inverse;
  const recorded = after ?? before;
  if (recorded === undefined) {
    return;
  }
  const target = and(
    eq(spells.id, recorded.id),
    eq(spells.questId, recorded.questId),
    spellOpenTo(user),
  );
  let columns:
    | typeof SPELL_COLUMNS
    | ReturnType<typeof getTableColumns<typeof spells>> = SPELL_COLUMNS;
  if (
    inverse.kind === "move" ||
    (inverse.redo === true && inverse.kind === "check")
  ) {
    columns = getTableColumns(spells);
  }
  const [current] = await tx
    .select(columns)
    .from(spells)
    .where(target)
    .for("update");
  if (after === undefined && before !== undefined && current === undefined) {
    const position = await insertionPosition(
      tx,
      user,
      before.listId,
      inverse.neighbour,
    );
    await tx.insert(spells).values({ ...before, position });
    return {
      ...flipped(inverse),
      after: { ...before, position },
    };
  }
  if (after === undefined || current === undefined) {
    return;
  }
  if (before !== undefined) {
    const [source] = await tx
      .select({ id: passages.id })
      .from(passages)
      .where(
        and(
          eq(passages.id, before.listId),
          eq(passages.questId, before.questId),
          passageOpenTo(user),
        ),
      );
    if (source === undefined) {
      return;
    }
    const changesPosition = inverse.kind === "place" || inverse.kind === "move";
    let neighbour: SpellId | undefined;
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
  if (!sameSpell(current, after)) {
    return;
  }
  const neighbour = await nextItem(tx, user, current);
  await tx.delete(spells).where(target);
  return { ...flipped(inverse), neighbour };
}

interface PassageTarget {
  readonly questId: GrimoireId;
  readonly listId: PassageId;
}

interface PreparedReversal {
  readonly id: string;
  readonly version: number;
  readonly kind: "undo" | "redo";
  readonly inverse: Inverse | undefined;
  readonly quests: readonly GrimoireId[];
  readonly activeGrimoire: GrimoireId | undefined;
  readonly checkOffAccount: UserId | undefined;
  readonly healingRecipients: readonly UserId[];
}

async function readPassageChange(
  tx: Transaction,
  user: UserId,
  { questId, listId }: PassageTarget,
  version: number,
): Promise<
  Pick<typeof passageChanges.$inferSelect, "id" | "inverse"> | undefined
> {
  const [row] = await tx
    .select({ id: passageChanges.id, inverse: passageChanges.inverse })
    .from(passageChanges)
    .innerJoin(passages, eq(passages.id, passageChanges.listId))
    .where(
      and(
        eq(passageChanges.listId, listId),
        eq(passageChanges.version, version),
        eq(passages.questId, questId),
        passageOpenTo(user),
      ),
    );
  return row;
}

// Undo may restore someone else's event. Lock that account before the
// quest, in the same order that account deletion takes locks.
async function preparePassageReversal(
  tx: Transaction,
  user: UserId,
  target: PassageTarget,
  { version, kind }: Pick<PreparedReversal, "version" | "kind">,
): Promise<PreparedReversal | undefined> {
  const row = await readPassageChange(tx, user, target, version);
  if (row === undefined) {
    return;
  }
  const inverse = PASSAGE_INVERSE.safeParse(row.inverse).data;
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
  const existingAccounts = new Set<UserId>();
  if (recipients.length > 0) {
    const locked = await tx
      .select({ id: users.id })
      .from(users)
      .where(inArray(users.id, [...new Set(recipients)]))
      .orderBy(users.id)
      .for("key share");
    for (const { id } of locked) {
      existingAccounts.add(USER_ID.parse(id));
    }
  }
  const sides = [inverse?.before, inverse?.after];
  let activeGrimoire: GrimoireId | undefined;
  if (
    kind === "redo" &&
    (inverse?.kind === "move" ||
      (inverse?.kind === "add" && inverse.before?.recurring === true) ||
      (inverse?.kind === "edit" &&
        inverse.before !== undefined &&
        inverse.after !== undefined &&
        !sameCadence(inverse.before, inverse.after)))
  ) {
    activeGrimoire = inverse.before?.questId;
  }
  return {
    id: row.id,
    version,
    kind,
    inverse,
    checkOffAccount,
    healingRecipients: recipients.filter((id) => existingAccounts.has(id)),
    activeGrimoire,
    quests: sides.flatMap((side) => side?.questId ?? []),
  };
}

function affectedPassages(listId: PassageId, inverse: Inverse): Set<PassageId> {
  const ids = new Set([listId]);
  for (const side of [inverse.before, inverse.after]) {
    if (side !== undefined) {
      ids.add(side.listId);
    }
  }
  return ids;
}

async function savePassageInverse(
  tx: Transaction,
  user: UserId,
  listId: PassageId,
  inverse: Inverse,
): Promise<number> {
  const ids = affectedPassages(listId, inverse);
  const versions = await tx
    .update(passages)
    .set({ version: sql`${passages.version} + 1` })
    .where(and(inArray(passages.id, [...ids]), passageOpenTo(user)))
    .returning({ listId: passages.id, version: passages.version });
  const source = versions.find((row) => row.listId === listId);
  if (source === undefined) {
    throw new Error("The changed list has no version");
  }
  let saved = inverse;
  if (ids.size > 1) {
    saved = { ...inverse, moveId: crypto.randomUUID() };
  }
  await tx
    .insert(passageChanges)
    .values(versions.map((version) => ({ ...version, inverse: saved })));
  return source.version;
}

async function reversePassageChange(
  tx: Transaction,
  user: UserId,
  { questId, listId }: PassageTarget,
  prepared: PreparedReversal | undefined,
): Promise<number | "missing" | "unchanged"> {
  if (prepared === undefined) {
    return "missing";
  }
  const { kind, inverse } = prepared;
  // Another request can consume the inverse while we wait for the quest.
  const row = await readPassageChange(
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
  const ids = affectedPassages(listId, inverse);
  let sameChange = eq(passageChanges.id, row.id);
  if (ids.size > 1) {
    sameChange = sql`${passageChanges.inverse} = ${JSON.stringify(row.inverse)}::jsonb`;
  }
  const changeRows = and(
    inArray(passageChanges.listId, [...ids]),
    sameChange,
    passageChangeOpenTo(user),
  );
  // Redo only while this is the latest change in every affected list.
  if (kind === "redo") {
    const current = await tx
      .select({ id: passageChanges.id })
      .from(passageChanges)
      .innerJoin(
        passages,
        and(
          eq(passages.id, passageChanges.listId),
          eq(passages.version, passageChanges.version),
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
  );
  if (next === undefined) {
    return "unchanged";
  }
  // A cross-list move leaves the same inverse in both lists.
  await tx.update(passageChanges).set({ inverse: null }).where(changeRows);
  return savePassageInverse(tx, user, listId, next);
}

export type { Inverse, PreparedReversal };
export {
  CHECK_OFF,
  PASSAGE_INVERSE,
  preparePassageReversal,
  reversePassageChange,
  savePassageInverse,
};
