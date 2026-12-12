// Zotero Collection lists in Postgres: each list's collection, settings and
// sync result, and the references it imported with their checkmarks and
// notes. Everyone a quest is open to may read its Zotero Collection lists,
// mark their references and write notes on them; the rest is its owner's (src/accounts/owner-scope.ts).
// The sync (src/zotero/zotero-sync.ts) talks to Zotero between
// beginZoteroSync and finishZoteroSync, outside any transaction.

import {
  and,
  eq,
  inArray,
  isNotNull,
  isNull,
  max,
  notInArray,
  sql,
} from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import {
  listOpenTo,
  listOwnedBy,
  questOwnedBy,
  zoteroConnectionOwnedBy,
  zoteroListOpenTo,
  zoteroListOwnedBy,
  zoteroNoteOpenTo,
  zoteroNoteOwnedBy,
  zoteroReferenceOpenTo,
  zoteroReferenceOwnedBy,
} from "@/accounts/owner-scope.ts";
import type { Clock } from "@/clock.ts";
import {
  type Database,
  getDb,
  inTransaction,
  type Transaction,
} from "@/db/client.ts";
import { databaseInstant } from "@/db/database-clock.ts";
import { moveBefore } from "@/db/move-before.ts";
import { expireReads, keepRead } from "@/db/read-cache.ts";
import { essayCitations } from "@/db/tables/essays.ts";
import { lists } from "@/db/tables/lists.ts";
import { quests } from "@/db/tables/quests.ts";
import { users } from "@/db/tables/users.ts";
import {
  zoteroConnections,
  zoteroLists,
  zoteroNotes,
  zoteroReferences,
} from "@/db/tables/zotero.ts";
import { withAppErrors } from "@/errors/to-app-error.ts";
import type { QuestId, UserId } from "@/ids.ts";
import { LIST_ID, LIST_WORD, type ListId } from "@/lists/list.ts";
import {
  findListNameConflict,
  type ListNameConflict,
} from "@/lists/list-name-store.ts";
import { arrivingListPlacement } from "@/lists/list-pin-store.ts";
import type { List } from "@/lists/list-store.ts";
import { NOTE_MAX, NOTE_TEXT } from "@/notes/plain-note.ts";
import { formatCount } from "@/ui/copy/count.ts";
import { noteFromHtml } from "./note-text.ts";
import { plainText } from "./works-cited.ts";
import {
  SYNC_RESULT,
  type SyncProblem,
  type SyncResult,
  UNAVAILABLE,
  type Unavailable,
  WORKS_CITED_ENTRY,
  type WorksCitedEntry,
  ZOTERO_NOTE_ID,
  ZOTERO_REFERENCE_ID,
  type ZoteroNoteId,
  type ZoteroReferenceId,
} from "./zotero.ts";
import type { ZoteroNote } from "./zotero-api.ts";

// How long a sync may hold its list before another may start: longer than
// any sync takes, so only a sync that never finished is overtaken.
const SYNC_HOLD: ReturnType<typeof sql> = sql`interval '5 minutes'`;
const LINE_BREAKS = /\s+/gu;
// The list's name when its collection's name makes no list name.
const FALLBACK_NAME = "Zotero Collection";
const LIST_NAME_MAX = 80;

// A note on a reference, as the list's page shows it.
interface ZoteroReferenceNote {
  readonly id: ZoteroNoteId;
  // The note's text: what waits for the next sync, else what Zotero had.
  readonly text: string;
  // Whether the text waits for the next sync.
  readonly waiting: boolean;
  // Whether it may be edited here: a note with formatting is edited in
  // Zotero.
  readonly editable: boolean;
  // Who wrote it: the person who last wrote it here, else the quest's
  // owner, whose library it is in. Undefined when they have no name.
  readonly author: string | undefined;
}

// The ordered reference entry as Overview shows it.
interface ZoteroReferenceSummary {
  readonly id: ZoteroReferenceId;
  readonly entry: WorksCitedEntry;
  readonly buried: boolean;
}

// One reference of a Zotero Collection list, as its Scroll page shows it.
interface ZoteroReference extends ZoteroReferenceSummary {
  // The item's page on zotero.org, if Zotero gave one.
  readonly href: string | undefined;
  // The checkmark as the last sync read it; undefined before a sync read
  // the checkmark tag.
  readonly checked: boolean | undefined;
  // The checkmark the next sync sends, if any.
  readonly pending: boolean | undefined;
  // Its notes, oldest first.
  readonly notes: readonly ZoteroReferenceNote[];
}

// A Zotero Collection list, as everyone in its quest sees it.
interface ZoteroList {
  readonly list: List;
  readonly collectionName: string;
  // The checkmark tag, if the list is checkable.
  readonly checkmarkTag: string | undefined;
  // Whether its references show checkmarks that may be changed: the list
  // is checkable, a sync read its tag, and its collection is available.
  readonly markable: boolean;
  // Whether checkmarks show at all: as markable, but also while the
  // collection is unavailable.
  readonly checkmarksShown: boolean;
  // The end of the last successful sync.
  readonly syncedAt: Date;
  readonly unavailable: Unavailable | undefined;
  readonly lastSync: SyncResult;
  readonly references: readonly ZoteroReference[];
  // How many checkmark changes and notes wait for the next sync.
  readonly pending: number;
}

// An item of the collection as a sync leaves it, in Works Cited order.
interface SyncedReference {
  readonly defaultCitationText: string | null;
  readonly key: string;
  readonly entry: WorksCitedEntry;
  readonly href: string | undefined;
  readonly checked: boolean | null;
}

// A note as a sync starts from it: its Zotero note, if a sync added it, the
// text that waits, and its edit count when the sync began.
interface StartNote {
  readonly id: string;
  readonly itemKey: string;
  readonly noteKey: string | undefined;
  readonly version: number | undefined;
  readonly pending: string | undefined;
  readonly revision: number;
}

// A note the sync added to Zotero or changed there, by its row's id.
interface SentNote {
  readonly noteKey: string;
  readonly version: number;
  readonly text: string;
}

// What a sync starts from: the list's collection and checkmark tag, each
// reference's pending change and mark count, and each note, when it
// began.
interface SyncStart {
  readonly questId: QuestId;
  readonly listId: ListId;
  readonly zoteroUserId: string;
  readonly collectionKey: string;
  readonly checkmarkTag: string | undefined;
  readonly references: readonly {
    readonly id: string;
    readonly itemKey: string;
    readonly entry: WorksCitedEntry;
    readonly pending: boolean | undefined;
    readonly markRevision: number;
  }[];
  readonly notes: readonly StartNote[];
}

// What a sync sent, whether it went on to succeed or not. confirmed holds
// each item whose checkmark Zotero now has as pending asked, and skipped
// each item whose pending changes were dropped because the item left the
// collection. notesSent holds each note Zotero now has as it waited, by its
// row's id.
interface SyncSent {
  readonly confirmed: ReadonlyMap<string, boolean>;
  readonly skipped: ReadonlySet<string>;
  readonly notesSent: ReadonlyMap<string, SentNote>;
}

// How the Zotero half of a sync went. A successful sync read the items and,
// unless Zotero didn't let it, their notes.
type SyncEnd =
  | (SyncSent & {
      readonly kind: "synced";
      readonly syncedAt: Date;
      readonly collectionName: string;
      readonly items: readonly SyncedReference[];
      readonly notes: readonly ZoteroNote[] | undefined;
    })
  | (SyncSent & {
      readonly kind: "failed";
      readonly problem: SyncProblem;
      readonly clock: Clock;
    });

type ReferenceRow = typeof zoteroReferences.$inferSelect;

function listNameOf(collectionName: string): string {
  const name = collectionName
    .replace(LINE_BREAKS, " ")
    .trim()
    .slice(0, LIST_NAME_MAX)
    .trim();
  return LIST_WORD.safeParse(name).data ?? FALLBACK_NAME;
}

function orUndefined<T>(value: T | null): T | undefined {
  if (value === null) {
    return undefined;
  }
  return value;
}

function toReference(
  row: ReferenceRow,
  notes: readonly ZoteroReferenceNote[],
): ZoteroReference {
  return {
    ...referenceSummary(row),
    href: orUndefined(row.href),
    checked: orUndefined(row.checked),
    pending: orUndefined(row.pending),
    notes,
  };
}

function referenceSummary({
  id,
  entry,
  buried,
}: Pick<ReferenceRow, "id" | "entry" | "buried">): ZoteroReferenceSummary {
  return {
    id: ZOTERO_REFERENCE_ID.parse(id),
    entry: WORKS_CITED_ENTRY.parse(entry),
    buried,
  };
}

async function readZoteroReferences(
  user: UserId,
  questId: QuestId,
  listId: ListId,
): Promise<ZoteroReferenceSummary[]> {
  "use cache";
  keepRead(user, [questId]);
  return await withAppErrors("readZoteroReferences", async () => {
    const rows = await getDb()
      .select({
        id: zoteroReferences.id,
        entry: zoteroReferences.entry,
        buried: zoteroReferences.buried,
      })
      .from(zoteroReferences)
      .where(
        and(
          eq(zoteroReferences.questId, questId),
          eq(zoteroReferences.listId, listId),
          zoteroReferenceOpenTo(user),
        ),
      )
      .orderBy(zoteroReferences.position, zoteroReferences.id);
    return rows.map(referenceSummary);
  });
}

const noteOwners = alias(users, "note_owners");

// The list's notes as user sees them, by their item's key.
async function readNotes(
  db: Database,
  user: UserId,
  listId: ListId,
): Promise<Map<string, ZoteroReferenceNote[]>> {
  const rows = await db
    .select({ note: zoteroNotes, author: users.name, owner: noteOwners.name })
    .from(zoteroNotes)
    .innerJoin(quests, eq(quests.id, zoteroNotes.questId))
    .innerJoin(noteOwners, eq(noteOwners.id, quests.userId))
    .leftJoin(users, eq(users.id, zoteroNotes.writtenBy))
    .where(and(eq(zoteroNotes.listId, listId), zoteroNoteOpenTo(user)))
    .orderBy(zoteroNotes.position, zoteroNotes.id);
  const byItem = new Map<string, ZoteroReferenceNote[]>();
  for (const { note, author, owner } of rows) {
    let by = owner ?? undefined;
    if (note.writtenBy !== null) {
      by = author ?? undefined;
    }
    byItem.set(note.itemKey, [
      ...(byItem.get(note.itemKey) ?? []),
      {
        id: ZOTERO_NOTE_ID.parse(note.id),
        text: note.pending ?? note.text,
        waiting: note.pending !== null,
        editable: note.plain,
        author: by,
      },
    ]);
  }
  return byItem;
}

async function readOne(
  db: Database,
  user: UserId,
  questId: QuestId,
  listId: ListId,
): Promise<ZoteroList | undefined> {
  const [row] = await db
    .select({ list: lists, zotero: zoteroLists })
    .from(zoteroLists)
    .innerJoin(lists, eq(lists.id, zoteroLists.listId))
    .where(
      and(
        eq(zoteroLists.listId, listId),
        eq(zoteroLists.questId, questId),
        zoteroListOpenTo(user),
        listOpenTo(user),
      ),
    );
  if (row === undefined) {
    return undefined;
  }
  const [rows, notes] = await Promise.all([
    db
      .select()
      .from(zoteroReferences)
      .where(
        and(eq(zoteroReferences.listId, listId), zoteroReferenceOpenTo(user)),
      )
      .orderBy(zoteroReferences.position, zoteroReferences.id),
    readNotes(db, user, listId),
  ]);
  const references = rows.map((reference) =>
    toReference(reference, notes.get(reference.itemKey) ?? []),
  );
  const waitingNotes = [...notes.values()]
    .flat()
    .filter(({ waiting }) => waiting).length;
  const { zotero } = row;
  const checkmarkTag = orUndefined(zotero.checkmarkTag);
  const checkmarksShown =
    checkmarkTag !== undefined && zotero.tagRead === checkmarkTag;
  const unavailable = UNAVAILABLE.safeParse(zotero.unavailable).data;
  return {
    list: {
      id: LIST_ID.parse(row.list.id),
      name: row.list.name,
      type: "zotero-collection",
      position: row.list.position,
      version: row.list.version,
    },
    collectionName: zotero.collectionName,
    checkmarkTag,
    checkmarksShown,
    markable: checkmarksShown && unavailable === undefined,
    syncedAt: zotero.syncedAt,
    unavailable,
    lastSync: SYNC_RESULT.parse(zotero.lastSync),
    references,
    pending:
      references.filter(({ pending }) => pending !== undefined).length +
      waitingNotes,
  };
}

// The quest's Zotero Collection list, as user sees it, or undefined when it
// isn't one or isn't open to them.
async function readZoteroList(
  user: UserId,
  questId: QuestId,
  listId: ListId,
): Promise<ZoteroList | undefined> {
  "use cache";
  keepRead(user, [questId]);
  return await withAppErrors("readZoteroList", () =>
    readOne(getDb(), user, questId, listId),
  );
}

function referenceValues(
  { questId, listId }: { readonly questId: QuestId; readonly listId: ListId },
  items: readonly SyncedReference[],
): (typeof zoteroReferences.$inferInsert)[] {
  return items.map(({ key, ...item }, position) => ({
    ...item,
    questId,
    listId,
    itemKey: key,
    position,
    searchText: plainText(item.entry),
  }));
}

interface ObservedNote {
  readonly itemKey: string;
  readonly noteKey: string;
  readonly version: number;
  readonly text: string;
  readonly plain: boolean;
  readonly sentId?: string;
}

function readNoteValues(note: ZoteroNote): ObservedNote {
  return {
    ...noteFromHtml(note.html),
    itemKey: note.parentItem,
    noteKey: note.key,
    version: note.version,
  };
}

function positionNotes(
  notes: Iterable<ObservedNote>,
  items: ReadonlySet<string>,
): (ObservedNote & { readonly position: number })[] {
  const counts = new Map<string, number>();
  const positioned: (ObservedNote & { readonly position: number })[] = [];
  for (const note of notes) {
    if (items.has(note.itemKey)) {
      const position = counts.get(note.itemKey) ?? 0;
      counts.set(note.itemKey, position + 1);
      positioned.push({ ...note, position });
    }
  }
  return positioned;
}

async function lockOwnedQuest(
  tx: Transaction,
  owner: UserId,
  questId: QuestId,
): Promise<boolean> {
  const [quest] = await tx
    .select({ id: quests.id })
    .from(quests)
    .where(and(eq(quests.id, questId), questOwnedBy(owner)))
    .for("update");
  return quest !== undefined;
}

// Adds a Zotero Collection list at the end of the owner's quest, holding
// the items in their order with their notes, as one successful import.
// Undefined when the quest isn't the owner's.
async function insertZoteroList(
  owner: UserId,
  questId: QuestId,
  source: {
    readonly zoteroUserId: string;
    readonly collectionKey: string;
    readonly collectionName: string;
    readonly checkmarkTag: string | undefined;
  },
  {
    items,
    notes,
    syncedAt,
  }: {
    readonly items: readonly SyncedReference[];
    readonly notes: readonly ZoteroNote[];
    readonly syncedAt: Date;
  },
): Promise<ListId | ListNameConflict | undefined> {
  const created = await withAppErrors("insertZoteroList", () =>
    inTransaction(async (tx) => {
      if (!(await lockOwnedQuest(tx, owner, questId))) {
        return;
      }
      const name = listNameOf(source.collectionName);
      const conflict = await findListNameConflict(tx, questId, name);
      if (conflict !== undefined) {
        return conflict;
      }
      const { position, pinnedPosition } = await arrivingListPlacement(
        tx,
        questId,
      );
      const [added] = await tx
        .insert(lists)
        .values({
          questId,
          name,
          type: "zotero-collection",
          position,
          pinnedPosition,
        })
        .returning({ id: lists.id });
      if (added === undefined) {
        throw new Error("Inserting a list returned no list");
      }
      const listId = LIST_ID.parse(added.id);
      const result: SyncResult = {
        kind: "synced",
        at: syncedAt.toISOString(),
        sent: 0,
        notesSent: 0,
        skipped: [],
        waiting: 0,
      };
      await tx.insert(zoteroLists).values({
        listId,
        questId,
        zoteroUserId: source.zoteroUserId,
        collectionKey: source.collectionKey,
        collectionName: source.collectionName,
        checkmarkTag: source.checkmarkTag ?? null,
        tagRead: source.checkmarkTag ?? null,
        syncedAt,
        lastSync: result,
      });
      const values = referenceValues({ questId, listId }, items);
      if (values.length > 0) {
        await tx.insert(zoteroReferences).values(values);
      }
      const noteRows = positionNotes(
        notes.map(readNoteValues),
        new Set(items.map(({ key }) => key)),
      ).map((note) => ({ ...note, questId, listId }));
      if (noteRows.length > 0) {
        await tx.insert(zoteroNotes).values(noteRows);
      }
      return listId;
    }),
  );
  if (typeof created === "string") {
    expireReads({ quests: [questId] });
  }
  return created;
}

interface ReferenceAddress {
  readonly questId: QuestId;
  readonly listId: ListId;
  readonly referenceId: ZoteroReferenceId;
}

interface LockedReference {
  readonly reference: Pick<
    ReferenceRow,
    "id" | "buried" | "checked" | "itemKey"
  >;
  readonly zotero: Pick<
    typeof zoteroLists.$inferSelect,
    "checkmarkTag" | "tagRead" | "unavailable"
  >;
}

// Member edits share the reference lock and collection access check.
// Reordering locks the collection first and keeps its own transaction.
async function editReference<Result extends string>(
  operation: "markZoteroReference" | "buryZoteroReference" | "saveZoteroNote",
  user: UserId,
  { questId, listId, referenceId }: ReferenceAddress,
  edit: (tx: Transaction, row: LockedReference) => Promise<Result>,
): Promise<Result | "missing"> {
  const outcome = await withAppErrors(operation, () =>
    inTransaction(async (tx) => {
      const [row] = await tx
        .select({
          reference: {
            id: zoteroReferences.id,
            buried: zoteroReferences.buried,
            checked: zoteroReferences.checked,
            itemKey: zoteroReferences.itemKey,
          },
          zotero: {
            checkmarkTag: zoteroLists.checkmarkTag,
            tagRead: zoteroLists.tagRead,
            unavailable: zoteroLists.unavailable,
          },
        })
        .from(zoteroReferences)
        .innerJoin(zoteroLists, eq(zoteroLists.listId, zoteroReferences.listId))
        .where(
          and(
            eq(zoteroReferences.id, referenceId),
            eq(zoteroReferences.listId, listId),
            eq(zoteroReferences.questId, questId),
            zoteroReferenceOpenTo(user),
            zoteroListOpenTo(user),
          ),
        )
        .for("update", { of: zoteroReferences });
      if (row === undefined) {
        return "missing";
      }
      return edit(tx, row);
    }),
  );
  if (outcome === "saved") {
    expireReads({ quests: [questId] });
  }
  return outcome;
}

// Sets user's checkmark on the reference as the list's pending change: the
// latest mark wins, and a mark back to the synced checkmark leaves nothing
// pending. "closed" when the list takes no marks now.
function markZoteroReference(
  user: UserId,
  address: ReferenceAddress,
  checked: boolean,
): Promise<"saved" | "missing" | "closed"> {
  return editReference(
    "markZoteroReference",
    user,
    address,
    async (
      tx: Transaction,
      { reference, zotero }: LockedReference,
    ): Promise<"saved" | "closed"> => {
      if (
        zotero.checkmarkTag === null ||
        zotero.tagRead !== zotero.checkmarkTag ||
        zotero.unavailable !== null ||
        reference.checked === null
      ) {
        return "closed";
      }
      let pending: boolean | null = checked;
      if (checked === reference.checked) {
        pending = null;
      }
      await tx
        .update(zoteroReferences)
        .set({
          pending,
          markRevision: sql`${zoteroReferences.markRevision} + 1`,
        })
        .where(
          and(
            eq(zoteroReferences.id, reference.id),
            zoteroReferenceOpenTo(user),
          ),
        );
      return "saved";
    },
  );
}

// Moves the reference to just before the reference before, or to the end
// of the list when before is undefined, for everyone in the quest. From
// then on a sync keeps the list's order. The order stays in Project Buddy:
// a Zotero collection has none.
async function moveZoteroReference(
  user: UserId,
  { questId, listId, referenceId }: ReferenceAddress,
  before: ZoteroReferenceId | undefined,
): Promise<"saved" | "unchanged" | "missing"> {
  const outcome = await withAppErrors("moveZoteroReference", () =>
    inTransaction(async (tx) => {
      // The list's row first, as a sync's finish locks it, so neither waits
      // on the other's references.
      const [zotero] = await tx
        .select({ listId: zoteroLists.listId })
        .from(zoteroLists)
        .where(
          and(
            eq(zoteroLists.listId, listId),
            eq(zoteroLists.questId, questId),
            zoteroListOpenTo(user),
          ),
        )
        .for("update");
      if (zotero === undefined) {
        return "missing";
      }
      const rows = await tx
        .select({ id: zoteroReferences.id })
        .from(zoteroReferences)
        .where(
          and(eq(zoteroReferences.listId, listId), zoteroReferenceOpenTo(user)),
        )
        .orderBy(zoteroReferences.position, zoteroReferences.id)
        .for("update");
      const position = moveBefore(
        zoteroReferences.id,
        rows.map(({ id }) => id),
        referenceId,
        before,
      );
      if (typeof position === "string") {
        return position;
      }
      await tx
        .update(zoteroReferences)
        .set({ position })
        .where(
          and(eq(zoteroReferences.listId, listId), zoteroReferenceOpenTo(user)),
        );
      await tx
        .update(zoteroLists)
        .set({ reordered: true })
        .where(and(eq(zoteroLists.listId, listId), zoteroListOpenTo(user)));
      return "saved";
    }),
  );
  if (outcome === "saved") {
    expireReads({ quests: [questId] });
  }
  return outcome;
}

// Buries the reference, setting it aside under the list's Buried section,
// or unburies it, for everyone in the quest. The reference keeps its place
// in the list's order throughout, so it comes back there. Burial stays in
// Project Buddy: a sync sends nothing for it and keeps it.
function buryZoteroReference(
  user: UserId,
  address: ReferenceAddress,
  buried: boolean,
): Promise<"saved" | "unchanged" | "missing"> {
  return editReference(
    "buryZoteroReference",
    user,
    address,
    async (
      tx: Transaction,
      { reference }: LockedReference,
    ): Promise<"saved" | "unchanged"> => {
      if (reference.buried === buried) {
        return "unchanged";
      }
      await tx
        .update(zoteroReferences)
        .set({ buried })
        .where(
          and(
            eq(zoteroReferences.id, reference.id),
            zoteroReferenceOpenTo(user),
          ),
        );
      return "saved";
    },
  );
}

// Saves user's text as a note on the reference, waiting for the owner's
// next sync: a new note, or the note given. A note back to the text Zotero
// has leaves nothing waiting. "closed" when the list's collection can't be
// reached; "formatted" when the note has formatting, to edit in Zotero.
async function saveZoteroNote(
  user: UserId,
  address: ReferenceAddress & { readonly noteId?: ZoteroNoteId | undefined },
  draft: string,
): Promise<"saved" | "missing" | "closed" | "formatted"> {
  const text = NOTE_TEXT.safeParse(draft).data;
  if (text === undefined) {
    throw new RangeError(
      `A note holds 1 to ${formatCount(NOTE_MAX)} characters`,
    );
  }
  const { questId, listId, noteId } = address;
  return await editReference(
    "saveZoteroNote",
    user,
    address,
    async (
      tx: Transaction,
      { reference, zotero }: LockedReference,
    ): Promise<"saved" | "missing" | "closed" | "formatted"> => {
      if (zotero.unavailable !== null) {
        return "closed";
      }
      const { itemKey } = reference;
      if (noteId === undefined) {
        const [last] = await tx
          .select({ position: max(zoteroNotes.position) })
          .from(zoteroNotes)
          .where(
            and(
              eq(zoteroNotes.listId, listId),
              eq(zoteroNotes.itemKey, itemKey),
              zoteroNoteOpenTo(user),
            ),
          );
        await tx.insert(zoteroNotes).values({
          questId,
          listId,
          itemKey,
          position: (last?.position ?? -1) + 1,
          text: "",
          plain: true,
          pending: text,
          revision: 1,
          writtenBy: user,
        });
        return "saved";
      }
      const [note] = await tx
        .select()
        .from(zoteroNotes)
        .where(
          and(
            eq(zoteroNotes.id, noteId),
            eq(zoteroNotes.listId, listId),
            eq(zoteroNotes.itemKey, itemKey),
            zoteroNoteOpenTo(user),
          ),
        )
        .for("update");
      if (note === undefined) {
        return "missing";
      }
      if (!note.plain) {
        return "formatted";
      }
      let pending: string | null = text;
      if (note.noteKey !== null && text === note.text) {
        pending = null;
      }
      await tx
        .update(zoteroNotes)
        .set({
          pending,
          revision: sql`${zoteroNotes.revision} + 1`,
          writtenBy: user,
        })
        .where(and(eq(zoteroNotes.id, note.id), zoteroNoteOpenTo(user)));
      return "saved";
    },
  );
}

async function lockOwned(
  tx: Transaction,
  owner: UserId,
  questId: QuestId,
  listId: ListId,
): Promise<typeof zoteroLists.$inferSelect | undefined> {
  const [row] = await tx
    .select()
    .from(zoteroLists)
    .where(
      and(
        eq(zoteroLists.listId, listId),
        eq(zoteroLists.questId, questId),
        zoteroListOwnedBy(owner),
      ),
    )
    .for("update");
  return row;
}

// Drops every pending checkmark change and waiting note in the owner's
// list: a note no sync added yet goes. False when the list isn't the
// owner's.
async function discardZoteroChanges(
  owner: UserId,
  questId: QuestId,
  listId: ListId,
): Promise<boolean> {
  const discarded = await withAppErrors("discardZoteroChanges", () =>
    inTransaction(async (tx) => {
      if ((await lockOwned(tx, owner, questId, listId)) === undefined) {
        return false;
      }
      await tx
        .update(zoteroReferences)
        .set({
          pending: null,
          markRevision: sql`${zoteroReferences.markRevision} + 1`,
        })
        .where(
          and(
            eq(zoteroReferences.listId, listId),
            isNotNull(zoteroReferences.pending),
            zoteroReferenceOwnedBy(owner),
          ),
        );
      await tx
        .delete(zoteroNotes)
        .where(
          and(
            eq(zoteroNotes.listId, listId),
            isNull(zoteroNotes.noteKey),
            zoteroNoteOwnedBy(owner),
          ),
        );
      await tx
        .update(zoteroNotes)
        .set({
          pending: null,
          revision: sql`${zoteroNotes.revision} + 1`,
        })
        .where(
          and(
            eq(zoteroNotes.listId, listId),
            isNotNull(zoteroNotes.pending),
            zoteroNoteOwnedBy(owner),
          ),
        );
      return true;
    }),
  );
  if (discarded) {
    expireReads({ quests: [questId] });
  }
  return discarded;
}

// Saves the owner's list name and checkmark tag (undefined when it isn't
// checkable). A name other than the collection's stops the list following
// the collection's renames. Changing the tag leaves Zotero as it is and
// waits for a sync to read the new tag. "pending" when the tag would
// change while checkmark changes wait; "needs-write" when the list would
// become checkable on a connection that can't change the library.
async function saveZoteroListSettings(
  owner: UserId,
  { questId, listId }: { readonly questId: QuestId; readonly listId: ListId },
  settings: {
    readonly name: string;
    readonly checkmarkTag: string | undefined;
  },
): Promise<"saved" | "missing" | "pending" | "needs-write" | ListNameConflict> {
  const outcome = await withAppErrors("saveZoteroListSettings", () =>
    inTransaction(async (tx) => {
      if (!(await lockOwnedQuest(tx, owner, questId))) {
        return "missing";
      }
      const zotero = await lockOwned(tx, owner, questId, listId);
      if (zotero === undefined) {
        return "missing";
      }
      const conflict = await findListNameConflict(
        tx,
        questId,
        settings.name,
        listId,
      );
      if (conflict !== undefined) {
        return conflict;
      }
      const checkmarkTag = settings.checkmarkTag ?? null;
      if (checkmarkTag !== zotero.checkmarkTag) {
        const [waiting] = await tx
          .select({ id: zoteroReferences.id })
          .from(zoteroReferences)
          .where(
            and(
              eq(zoteroReferences.listId, listId),
              isNotNull(zoteroReferences.pending),
              zoteroReferenceOwnedBy(owner),
            ),
          )
          .limit(1);
        if (waiting !== undefined) {
          return "pending";
        }
      }
      if (checkmarkTag !== null && zotero.checkmarkTag === null) {
        const [connection] = await tx
          .select({ writeAccess: zoteroConnections.writeAccess })
          .from(zoteroConnections)
          .where(zoteroConnectionOwnedBy(owner));
        if (connection?.writeAccess !== true) {
          return "needs-write";
        }
      }
      await tx
        .update(zoteroLists)
        .set({
          checkmarkTag,
          customName: settings.name !== listNameOf(zotero.collectionName),
        })
        .where(and(eq(zoteroLists.listId, listId), zoteroListOwnedBy(owner)));
      await tx
        .update(lists)
        .set({ name: settings.name })
        .where(and(eq(lists.id, listId), listOwnedBy(owner)));
      return "saved";
    }),
  );
  if (outcome === "saved") {
    expireReads({ quests: [questId] });
  }
  return outcome;
}

// Removes the owner's Zotero Collection list with its references and
// pending changes, leaving Zotero as it is. False when there was none.
async function removeZoteroList(
  owner: UserId,
  questId: QuestId,
  listId: ListId,
): Promise<boolean> {
  const removed = await withAppErrors("removeZoteroList", () =>
    getDb()
      .delete(lists)
      .where(
        and(
          eq(lists.id, listId),
          eq(lists.questId, questId),
          eq(lists.type, "zotero-collection"),
          listOwnedBy(owner),
        ),
      )
      .returning({ id: lists.id }),
  );
  if (removed.length === 0) {
    return false;
  }
  expireReads({ quests: [questId] });
  return true;
}

// Capture both sets of revisions in one statement while the sync holds its list.
async function syncRevisions(
  tx: Transaction,
  owner: UserId,
  listId: ListId,
): Promise<Pick<SyncStart, "references" | "notes">> {
  const rows = await tx
    .select({
      kind: sql<"reference" | "note">`'reference'::text`,
      id: zoteroReferences.id,
      itemKey: zoteroReferences.itemKey,
      position: zoteroReferences.position,
      revision: zoteroReferences.markRevision,
      entry: zoteroReferences.entry,
      mark: zoteroReferences.pending,
      noteKey: sql<string | null>`null::text`,
      noteVersion: sql<number | null>`null::integer`,
      noteText: sql<string | null>`null::text`,
    })
    .from(zoteroReferences)
    .where(
      and(eq(zoteroReferences.listId, listId), zoteroReferenceOwnedBy(owner)),
    )
    .unionAll(
      tx
        .select({
          kind: sql<"reference" | "note">`'note'::text`,
          id: zoteroNotes.id,
          itemKey: zoteroNotes.itemKey,
          position: zoteroNotes.position,
          revision: zoteroNotes.revision,
          entry: sql`null::jsonb`,
          mark: sql<boolean | null>`null::boolean`,
          noteKey: zoteroNotes.noteKey,
          noteVersion: zoteroNotes.version,
          noteText: zoteroNotes.pending,
        })
        .from(zoteroNotes)
        .where(and(eq(zoteroNotes.listId, listId), zoteroNoteOwnedBy(owner))),
    )
    // Send pending checkmarks in Works Cited order.
    .orderBy(zoteroReferences.position, zoteroReferences.id);
  const references: SyncStart["references"][number][] = [];
  const notes: StartNote[] = [];
  for (const row of rows) {
    if (row.kind === "reference") {
      references.push({
        id: row.id,
        itemKey: row.itemKey,
        entry: WORKS_CITED_ENTRY.parse(row.entry),
        pending: orUndefined(row.mark),
        markRevision: row.revision,
      });
    } else {
      notes.push({
        id: row.id,
        itemKey: row.itemKey,
        noteKey: orUndefined(row.noteKey),
        version: orUndefined(row.noteVersion),
        pending: orUndefined(row.noteText),
        revision: row.revision,
      });
    }
  }
  return { references, notes };
}

// Holds the owner's list for a sync and answers what the sync starts from;
// "already-syncing" while another sync holds it.
function beginZoteroSync(
  owner: UserId,
  questId: QuestId,
  listId: ListId,
  now?: Date,
): Promise<SyncStart | "missing" | "already-syncing"> {
  return withAppErrors("beginZoteroSync", () =>
    inTransaction(async (tx) => {
      const zotero = await lockOwned(tx, owner, questId, listId);
      if (zotero === undefined) {
        return "missing";
      }
      const [held] = await tx
        .update(zoteroLists)
        .set({ syncStartedAt: databaseInstant(now) })
        .where(
          and(
            eq(zoteroLists.listId, listId),
            zoteroListOwnedBy(owner),
            sql`(${zoteroLists.syncStartedAt} is null or ${zoteroLists.syncStartedAt} < ${databaseInstant(now)} - ${SYNC_HOLD})`,
          ),
        )
        .returning({ listId: zoteroLists.listId });
      if (held === undefined) {
        return "already-syncing";
      }
      const revisions = await syncRevisions(tx, owner, listId);
      return {
        questId,
        listId,
        zoteroUserId: zotero.zoteroUserId,
        collectionKey: zotero.collectionKey,
        checkmarkTag: orUndefined(zotero.checkmarkTag),
        ...revisions,
      };
    }),
  );
}

// A local edit survives sync if it still differs from Zotero and the sync
// did not handle that revision.
function editAfterSync<T>(
  pending: T | null,
  revision: number,
  startedRevision: number | undefined,
  settled: T | null,
): T | null {
  if (pending === null || revision === startedRevision || pending === settled) {
    return null;
  }
  return pending;
}

function setNote(
  tx: Transaction,
  owner: UserId,
  id: string,
  change: Partial<typeof zoteroNotes.$inferInsert>,
): Promise<unknown> {
  return tx
    .update(zoteroNotes)
    .set(change)
    .where(and(eq(zoteroNotes.id, id), zoteroNoteOwnedBy(owner)));
}

// Sent notes override text read before the writes. Only a complete note
// read establishes order or shows that a note has gone from Zotero.
async function applyNotes(
  tx: Transaction,
  owner: UserId,
  start: SyncStart,
  end: SyncEnd,
): Promise<number> {
  const { questId, listId } = start;
  const rows = await tx
    .select()
    .from(zoteroNotes)
    .where(and(eq(zoteroNotes.listId, listId), zoteroNoteOwnedBy(owner)))
    .for("update");
  const rowById = new Map(rows.map((row) => [row.id, row]));
  const rowByKey = new Map(rows.map((row) => [row.noteKey, row]));
  const started = new Map(start.notes.map((note) => [note.id, note]));
  let membership: ReadonlySet<string> | undefined;
  const notes = new Map<string, ObservedNote>();
  if (end.kind === "synced" && end.notes !== undefined) {
    membership = new Set(end.items.map(({ key }) => key));
    for (const read of end.notes) {
      notes.set(read.key, readNoteValues(read));
    }
  }
  for (const [sentId, sent] of end.notesSent) {
    const previous = started.get(sentId);
    const itemKey = notes.get(sent.noteKey)?.itemKey ?? previous?.itemKey;
    // Zotero can delete a note between the read and the write that replaces it.
    if (previous?.noteKey !== undefined && previous.noteKey !== sent.noteKey) {
      notes.delete(previous.noteKey);
    }
    if (itemKey !== undefined) {
      notes.set(sent.noteKey, { ...sent, itemKey, plain: true, sentId });
    }
  }
  let observed: Iterable<ObservedNote & { readonly position?: number }> =
    notes.values();
  if (membership !== undefined) {
    observed = positionNotes(observed, membership);
  }

  const writes: Promise<unknown>[] = [];
  const inserts: (typeof zoteroNotes.$inferInsert)[] = [];
  const dropped: string[] = [];
  let waiting = 0;
  for (const { sentId, position, ...values } of observed) {
    let row = rowByKey.get(values.noteKey);
    if (sentId !== undefined) {
      row = rowById.get(sentId);
    }
    if (row === undefined) {
      if (position !== undefined) {
        inserts.push({ ...values, position, questId, listId });
      }
    } else {
      rowById.delete(row.id);
      const startedRevision = started.get(row.id)?.revision;
      let edit = row.pending;
      let sentRevision: number | undefined;
      if (sentId !== undefined) {
        // An edit back to the previous text can clear pending while Sync runs.
        edit = row.pending ?? row.text;
        sentRevision = startedRevision;
      }
      const pending = editAfterSync(
        edit,
        row.revision,
        sentRevision,
        values.text,
      );
      let { writtenBy } = row;
      if (
        sentId === undefined &&
        pending === null &&
        values.text !== row.text
      ) {
        writtenBy = null;
      }
      waiting += Number(pending !== null);
      writes.push(
        setNote(tx, owner, row.id, {
          ...values,
          position: position ?? row.position,
          pending,
          writtenBy,
        }),
      );
    }
  }

  for (const row of rowById.values()) {
    const unedited = row.revision === started.get(row.id)?.revision;
    if (membership !== undefined) {
      const editedSince = !unedited && row.pending !== null;
      if (
        !membership.has(row.itemKey) ||
        (row.noteKey !== null && !editedSince)
      ) {
        dropped.push(row.id);
      } else {
        if (row.noteKey !== null) {
          writes.push(
            setNote(tx, owner, row.id, {
              noteKey: null,
              version: null,
              text: "",
            }),
          );
        }
        waiting += Number(row.pending !== null);
      }
    } else if (end.skipped.has(row.itemKey) && unedited) {
      if (row.noteKey === null) {
        dropped.push(row.id);
      } else {
        writes.push(setNote(tx, owner, row.id, { pending: null }));
      }
    } else {
      waiting += Number(row.pending !== null);
    }
  }
  await Promise.all(writes);
  if (dropped.length > 0) {
    await tx
      .delete(zoteroNotes)
      .where(and(inArray(zoteroNotes.id, dropped), zoteroNoteOwnedBy(owner)));
  }
  if (inserts.length > 0) {
    await tx.insert(zoteroNotes).values(inserts);
  }
  return waiting;
}

// Each item's place once a sync leaves the list: its Works Cited place, or
// once someone reordered the list, its place among the references the list
// keeps, given in their order, with items new to the list after them in
// Works Cited order.
function syncedPlaces(
  items: readonly SyncedReference[],
  kept: readonly ReferenceRow[] | undefined,
): ReadonlyMap<string, number> {
  if (kept === undefined) {
    return new Map(items.map(({ key }, index) => [key, index]));
  }
  const places = new Map(kept.map(({ itemKey }, index) => [itemKey, index]));
  for (const { key } of items) {
    if (!places.has(key)) {
      places.set(key, places.size);
    }
  }
  return places;
}

async function applySynced(
  tx: Transaction,
  owner: UserId,
  {
    start,
    reordered,
  }: { readonly start: SyncStart; readonly reordered: boolean },
  end: Extract<SyncEnd, { kind: "synced" }>,
): Promise<number> {
  const { questId, listId } = start;
  const keys = end.items.map(({ key }) => key);
  const removed = and(
    eq(zoteroReferences.listId, listId),
    zoteroReferenceOwnedBy(owner),
  );
  if (keys.length === 0) {
    await tx.delete(zoteroReferences).where(removed);
  } else {
    await tx
      .delete(zoteroReferences)
      .where(and(removed, notInArray(zoteroReferences.itemKey, keys)));
  }
  const current = await tx
    .select()
    .from(zoteroReferences)
    .where(
      and(eq(zoteroReferences.listId, listId), zoteroReferenceOwnedBy(owner)),
    )
    .orderBy(zoteroReferences.position, zoteroReferences.id)
    .for("update");
  const byKey = new Map(current.map((row) => [row.itemKey, row]));
  const started = new Map(
    start.references.map((reference) => [reference.id, reference]),
  );
  const values = referenceValues({ questId, listId }, end.items);
  let kept: readonly ReferenceRow[] | undefined;
  if (reordered) {
    kept = current;
  }
  const places = syncedPlaces(end.items, kept);
  const rows = values.map((value) => {
    const row = byKey.get(value.itemKey);
    let pending: boolean | null = null;
    if (row !== undefined) {
      const startedReference = started.get(row.id);
      pending = editAfterSync(
        row.pending ?? row.checked,
        row.markRevision,
        startedReference?.markRevision,
        value.checked ?? null,
      );
    }
    return {
      ...value,
      position: places.get(value.itemKey) ?? value.position,
      pending,
    };
  });
  if (rows.length > 0) {
    await tx
      .insert(zoteroReferences)
      .values(rows)
      .onConflictDoUpdate({
        target: [zoteroReferences.listId, zoteroReferences.itemKey],
        set: {
          position: sql`excluded.position`,
          entry: sql`excluded.entry`,
          searchText: sql`excluded.search_text`,
          defaultCitationText: sql`excluded.default_citation_text`,
          href: sql`excluded.href`,
          checked: sql`excluded.checked`,
          pending: sql`excluded.pending`,
        },
      });
  }
  await tx
    .update(essayCitations)
    .set({
      defaultText: sql`coalesce(${zoteroReferences.defaultCitationText}, ${essayCitations.defaultText})`,
      worksCited: zoteroReferences.entry,
      referenceHref: zoteroReferences.href,
    })
    .from(zoteroReferences)
    .where(
      and(
        eq(zoteroReferences.listId, listId),
        eq(essayCitations.referenceId, zoteroReferences.id),
      ),
    );
  return rows.filter(({ pending }) => pending !== null).length;
}

function skippedEntries(
  start: SyncStart,
  skipped: ReadonlySet<string>,
): { key: string; text: string }[] {
  return start.references
    .filter(({ itemKey }) => skipped.has(itemKey))
    .map(({ itemKey, entry }) => ({ key: itemKey, text: plainText(entry) }));
}

async function applyFailed(
  tx: Transaction,
  owner: UserId,
  start: SyncStart,
  end: SyncEnd & { kind: "failed" },
): Promise<number> {
  const { listId } = start;
  const rows = await tx
    .select()
    .from(zoteroReferences)
    .where(
      and(eq(zoteroReferences.listId, listId), zoteroReferenceOwnedBy(owner)),
    )
    .for("update");
  const started = new Map(
    start.references.map((reference) => [reference.id, reference]),
  );
  const updated = rows.map((row) => {
    const confirmed = end.confirmed.get(row.itemKey);
    const unmarked = row.markRevision === started.get(row.id)?.markRevision;
    if (confirmed !== undefined) {
      return {
        row,
        checked: confirmed,
        pending: editAfterSync(
          row.pending ?? row.checked,
          row.markRevision,
          started.get(row.id)?.markRevision,
          confirmed,
        ),
      };
    }
    if (end.skipped.has(row.itemKey) && unmarked) {
      return { row, checked: row.checked, pending: null };
    }
    return { row, checked: row.checked, pending: row.pending };
  });
  await Promise.all(
    updated
      .filter(
        ({ row, checked, pending }) =>
          checked !== row.checked || pending !== row.pending,
      )
      .map(({ row, checked, pending }) =>
        tx
          .update(zoteroReferences)
          .set({ checked, pending })
          .where(
            and(eq(zoteroReferences.id, row.id), zoteroReferenceOwnedBy(owner)),
          ),
      ),
  );
  return updated.filter(({ pending }) => pending !== null).length;
}

// Saves what the sync found and did, and lets the list go for the next
// sync. A successful sync replaces the references with the items: in Works
// Cited order, or once someone reordered the list, in the list's order
// with new items at the end. It keeps only pending changes marked while it
// ran that differ from the new checkmarks. A failed one keeps the
// references, records the changes Zotero confirmed, and leaves the rest
// pending. Nothing changes when the list went while the sync ran.
async function finishZoteroSync(
  owner: UserId,
  start: SyncStart,
  end: SyncEnd,
): Promise<void> {
  const { questId, listId } = start;
  await withAppErrors("finishZoteroSync", () =>
    inTransaction(async (tx) => {
      if (
        end.kind === "synced" &&
        !(await lockOwnedQuest(tx, owner, questId))
      ) {
        return;
      }
      // Lock the list before its references, as a move does.
      const zotero = await lockOwned(tx, owner, questId, listId);
      if (zotero === undefined) {
        return;
      }
      const sent = {
        sent: end.confirmed.size,
        notesSent: end.notesSent.size,
        skipped: skippedEntries(start, end.skipped),
      };
      const change: Partial<typeof zoteroLists.$inferInsert> = {
        syncStartedAt: null,
      };
      let result: SyncResult;
      if (end.kind === "synced") {
        const waiting = await applySynced(
          tx,
          owner,
          { start, reordered: zotero.reordered },
          end,
        );
        change.collectionName = end.collectionName;
        change.tagRead = start.checkmarkTag ?? null;
        change.syncedAt = end.syncedAt;
        change.unavailable = null;
        result = {
          ...sent,
          waiting,
          kind: "synced",
          at: end.syncedAt.toISOString(),
        };
      } else {
        const waiting = await applyFailed(tx, owner, start, end);
        change.unavailable = UNAVAILABLE.safeParse(end.problem).data;
        result = {
          ...sent,
          waiting,
          kind: "failed",
          at: end.clock().toISOString(),
          problem: end.problem,
        };
      }
      // Member edits also lock the reference before touching its notes.
      const notesWaiting = await applyNotes(tx, owner, start, end);
      await tx
        .update(zoteroLists)
        .set({
          ...change,
          lastSync: { ...result, waiting: result.waiting + notesWaiting },
        })
        .where(and(eq(zoteroLists.listId, listId), zoteroListOwnedBy(owner)));
      if (end.kind === "synced" && !zotero.customName) {
        const name = listNameOf(end.collectionName);
        if (
          (await findListNameConflict(tx, questId, name, listId)) === undefined
        ) {
          await tx
            .update(lists)
            .set({ name })
            .where(and(eq(lists.id, listId), listOwnedBy(owner)));
        }
      }
    }),
  );
  expireReads({ quests: [questId] });
}

export type {
  SentNote,
  StartNote,
  SyncedReference,
  SyncStart,
  ZoteroList,
  ZoteroReference,
  ZoteroReferenceNote,
  ZoteroReferenceSummary,
};
export {
  beginZoteroSync,
  buryZoteroReference,
  discardZoteroChanges,
  finishZoteroSync,
  insertZoteroList,
  markZoteroReference,
  moveZoteroReference,
  readZoteroList,
  readZoteroReferences,
  removeZoteroList,
  saveZoteroListSettings,
  saveZoteroNote,
};
