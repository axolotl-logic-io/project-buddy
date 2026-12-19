// Zotero Collection lists in Postgres: each list's collection, settings and
// sync result, and the references it imported with their checkmarks and
// notes. Everyone a quest is open to may read its Zotero Collection lists,
// mark their references and write notes on them; the rest is its owner's (src/server/infrastructure/db/owner-scope.ts).
// The sync (src/server/writes/zotero/zotero-sync.ts) talks to Zotero between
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
import {
  getDb,
  inTransaction,
  type Transaction,
} from "@/server/infrastructure/db/client.ts";
import { databaseInstant } from "@/server/infrastructure/db/database-clock.ts";
import { moveBefore } from "@/server/infrastructure/db/move-before.ts";
import {
  grimoireOwnedBy,
  passageOwnedBy,
  zoteroConnectionOwnedBy,
  zoteroNoteOpenTo,
  zoteroNoteOwnedBy,
  zoteroPassageOpenTo,
  zoteroPassageOwnedBy,
  zoteroReferenceOpenTo,
  zoteroReferenceOwnedBy,
} from "@/server/infrastructure/db/owner-scope.ts";
import { expireReads } from "@/server/infrastructure/db/read-cache.ts";
import { essayCitations } from "@/server/infrastructure/db/tables/essays.ts";
import { quests } from "@/server/infrastructure/db/tables/grimoires.ts";
import { passages } from "@/server/infrastructure/db/tables/passages.ts";
import {
  zoteroConnections,
  zoteroNotes,
  zoteroPassages,
  zoteroReferences,
} from "@/server/infrastructure/db/tables/zotero.ts";
import { withAppErrors } from "@/server/infrastructure/errors/to-app-error.ts";
import type { ZoteroNote } from "@/server/infrastructure/zotero/zotero-api.ts";
import { findPassageNameConflict } from "@/server/reads/passages/passage-name-store.ts";
import type { ReferenceRow } from "@/server/reads/zotero/zotero-passage-reads.ts";
import { orUndefined } from "@/server/shared/zotero/zotero-values.ts";
import { arrivingPassagePlacement } from "@/server/writes/passages/passage-pin-store.ts";
import type { PassageNameConflict } from "@/shared/contracts/passages/passage.ts";
import type { Clock } from "@/shared/domain/clock.ts";
import type { GrimoireId, UserId } from "@/shared/domain/ids.ts";
import { NOTE_MAX, NOTE_TEXT } from "@/shared/domain/notes/plain-note.ts";
import {
  PASSAGE_ID,
  PASSAGE_WORD,
  type PassageId,
} from "@/shared/domain/passages/passage.ts";
import { noteFromHtml } from "@/shared/domain/zotero/note-text.ts";
import { plainText } from "@/shared/domain/zotero/works-cited.ts";
import {
  type SyncProblem,
  type SyncResult,
  UNAVAILABLE,
  WORKS_CITED_ENTRY,
  type WorksCitedEntry,
  type ZoteroNoteId,
  type ZoteroReferenceId,
} from "@/shared/domain/zotero/zotero.ts";
import { formatCount } from "@/shared/presentation/copy/count.ts";

// How long a sync may hold its list before another may start: longer than
// any sync takes, so only a sync that never finished is overtaken.
const SYNC_HOLD: ReturnType<typeof sql> = sql`interval '5 minutes'`;
const LINE_BREAKS = /\s+/gu;
// The list's name when its collection's name makes no list name.
const FALLBACK_NAME = "Zotero Collection";
const PASSAGE_NAME_MAX = 80;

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
  readonly questId: GrimoireId;
  readonly listId: PassageId;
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

function passageNameOf(collectionName: string): string {
  const name = collectionName
    .replace(LINE_BREAKS, " ")
    .trim()
    .slice(0, PASSAGE_NAME_MAX)
    .trim();
  return PASSAGE_WORD.safeParse(name).data ?? FALLBACK_NAME;
}

function referenceValues(
  {
    questId,
    listId,
  }: { readonly questId: GrimoireId; readonly listId: PassageId },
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

async function lockOwnedGrimoire(
  tx: Transaction,
  owner: UserId,
  questId: GrimoireId,
): Promise<boolean> {
  const [quest] = await tx
    .select({ id: quests.id })
    .from(quests)
    .where(and(eq(quests.id, questId), grimoireOwnedBy(owner)))
    .for("update");
  return quest !== undefined;
}

// Adds a Zotero Collection list at the end of the owner's quest, holding
// the items in their order with their notes, as one successful import.
// Undefined when the quest isn't the owner's.
async function insertZoteroPassage(
  owner: UserId,
  questId: GrimoireId,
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
): Promise<PassageId | PassageNameConflict | undefined> {
  const created = await withAppErrors("insertZoteroList", () =>
    inTransaction(async (tx) => {
      if (!(await lockOwnedGrimoire(tx, owner, questId))) {
        return;
      }
      const name = passageNameOf(source.collectionName);
      const conflict = await findPassageNameConflict(tx, questId, name);
      if (conflict !== undefined) {
        return conflict;
      }
      const { position, pinnedPosition } = await arrivingPassagePlacement(
        tx,
        questId,
      );
      const [added] = await tx
        .insert(passages)
        .values({
          questId,
          name,
          type: "zotero-collection",
          position,
          pinnedPosition,
        })
        .returning({ id: passages.id });
      if (added === undefined) {
        throw new Error("Inserting a list returned no list");
      }
      const listId = PASSAGE_ID.parse(added.id);
      const result: SyncResult = {
        kind: "synced",
        at: syncedAt.toISOString(),
        sent: 0,
        notesSent: 0,
        skipped: [],
        waiting: 0,
      };
      await tx.insert(zoteroPassages).values({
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
  readonly questId: GrimoireId;
  readonly listId: PassageId;
  readonly referenceId: ZoteroReferenceId;
}

interface LockedReference {
  readonly reference: Pick<
    ReferenceRow,
    "id" | "buried" | "checked" | "itemKey"
  >;
  readonly zotero: Pick<
    typeof zoteroPassages.$inferSelect,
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
            checkmarkTag: zoteroPassages.checkmarkTag,
            tagRead: zoteroPassages.tagRead,
            unavailable: zoteroPassages.unavailable,
          },
        })
        .from(zoteroReferences)
        .innerJoin(
          zoteroPassages,
          eq(zoteroPassages.listId, zoteroReferences.listId),
        )
        .where(
          and(
            eq(zoteroReferences.id, referenceId),
            eq(zoteroReferences.listId, listId),
            eq(zoteroReferences.questId, questId),
            zoteroReferenceOpenTo(user),
            zoteroPassageOpenTo(user),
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
// then on a sync keeps the list's order. The order stays in Drudgery's Downfall:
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
        .select({ listId: zoteroPassages.listId })
        .from(zoteroPassages)
        .where(
          and(
            eq(zoteroPassages.listId, listId),
            eq(zoteroPassages.questId, questId),
            zoteroPassageOpenTo(user),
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
        .update(zoteroPassages)
        .set({ reordered: true })
        .where(
          and(eq(zoteroPassages.listId, listId), zoteroPassageOpenTo(user)),
        );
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
// Drudgery's Downfall: a sync sends nothing for it and keeps it.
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
  questId: GrimoireId,
  listId: PassageId,
): Promise<typeof zoteroPassages.$inferSelect | undefined> {
  const [row] = await tx
    .select()
    .from(zoteroPassages)
    .where(
      and(
        eq(zoteroPassages.listId, listId),
        eq(zoteroPassages.questId, questId),
        zoteroPassageOwnedBy(owner),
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
  questId: GrimoireId,
  listId: PassageId,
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
async function saveZoteroPassageSettings(
  owner: UserId,
  {
    questId,
    listId,
  }: { readonly questId: GrimoireId; readonly listId: PassageId },
  settings: {
    readonly name: string;
    readonly checkmarkTag: string | undefined;
  },
): Promise<
  "saved" | "missing" | "pending" | "needs-write" | PassageNameConflict
> {
  const outcome = await withAppErrors("saveZoteroListSettings", () =>
    inTransaction(async (tx) => {
      if (!(await lockOwnedGrimoire(tx, owner, questId))) {
        return "missing";
      }
      const zotero = await lockOwned(tx, owner, questId, listId);
      if (zotero === undefined) {
        return "missing";
      }
      const conflict = await findPassageNameConflict(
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
        .update(zoteroPassages)
        .set({
          checkmarkTag,
          customName: settings.name !== passageNameOf(zotero.collectionName),
        })
        .where(
          and(eq(zoteroPassages.listId, listId), zoteroPassageOwnedBy(owner)),
        );
      await tx
        .update(passages)
        .set({ name: settings.name })
        .where(and(eq(passages.id, listId), passageOwnedBy(owner)));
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
async function removeZoteroPassage(
  owner: UserId,
  questId: GrimoireId,
  listId: PassageId,
): Promise<boolean> {
  const removed = await withAppErrors("removeZoteroList", () =>
    getDb()
      .delete(passages)
      .where(
        and(
          eq(passages.id, listId),
          eq(passages.questId, questId),
          eq(passages.type, "zotero-collection"),
          passageOwnedBy(owner),
        ),
      )
      .returning({ id: passages.id }),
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
  listId: PassageId,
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
  questId: GrimoireId,
  listId: PassageId,
  now?: Date,
): Promise<SyncStart | "missing" | "already-syncing"> {
  return withAppErrors("beginZoteroSync", () =>
    inTransaction(async (tx) => {
      const zotero = await lockOwned(tx, owner, questId, listId);
      if (zotero === undefined) {
        return "missing";
      }
      const [held] = await tx
        .update(zoteroPassages)
        .set({ syncStartedAt: databaseInstant(now) })
        .where(
          and(
            eq(zoteroPassages.listId, listId),
            zoteroPassageOwnedBy(owner),
            sql`(${zoteroPassages.syncStartedAt} is null or ${zoteroPassages.syncStartedAt} < ${databaseInstant(now)} - ${SYNC_HOLD})`,
          ),
        )
        .returning({ listId: zoteroPassages.listId });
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
        !(await lockOwnedGrimoire(tx, owner, questId))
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
      const change: Partial<typeof zoteroPassages.$inferInsert> = {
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
        .update(zoteroPassages)
        .set({
          ...change,
          lastSync: { ...result, waiting: result.waiting + notesWaiting },
        })
        .where(
          and(eq(zoteroPassages.listId, listId), zoteroPassageOwnedBy(owner)),
        );
      if (end.kind === "synced" && !zotero.customName) {
        const name = passageNameOf(end.collectionName);
        if (
          (await findPassageNameConflict(tx, questId, name, listId)) ===
          undefined
        ) {
          await tx
            .update(passages)
            .set({ name })
            .where(and(eq(passages.id, listId), passageOwnedBy(owner)));
        }
      }
    }),
  );
  expireReads({ quests: [questId] });
}

export type { SentNote, StartNote, SyncedReference, SyncStart };
export {
  beginZoteroSync,
  buryZoteroReference,
  discardZoteroChanges,
  finishZoteroSync,
  insertZoteroPassage,
  markZoteroReference,
  moveZoteroReference,
  removeZoteroPassage,
  saveZoteroNote,
  saveZoteroPassageSettings,
};
