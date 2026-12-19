// Importing a Zotero collection as a list, and syncing the list with it.
// A sync holds the list in the database, talks to Zotero outside any
// transaction, then saves what it found and did
// (src/zotero/zotero-list-store.ts). It sends each pending checkmark change
// as a change to the item's tags, keeping its other tags and fields, and
// reads the item again when someone changed it in Zotero meanwhile. It
// sends each waiting note as a child note of its item: a note someone
// changed in Zotero meanwhile takes the text sent, and a note deleted there
// is added again.

import {
  createNote,
  readCollectionItems,
  readCollectionName,
  readCollectionNotes,
  readItem,
  readNote,
  writeNote,
  writeTags,
  type ZoteroItem,
  type ZoteroKey,
  type ZoteroNote,
  ZoteroProblem,
  type ZoteroTag,
} from "@/server/infrastructure/zotero/zotero-api.ts";
import {
  readZoteroKey,
  type ZoteroConnectionKey,
} from "@/server/reads/zotero/zotero-key-reads.ts";
import type { PassageNameConflict } from "@/shared/contracts/passages/passage.ts";
import { type Clock, systemNow } from "@/shared/domain/clock.ts";
import type { GrimoireId, UserId } from "@/shared/domain/ids.ts";
import type { PassageId } from "@/shared/domain/passages/passage.ts";
import { noteHtml } from "@/shared/domain/zotero/note-text.ts";
import { inWorksCitedOrder } from "@/shared/domain/zotero/works-cited.ts";
import type { SyncProblem } from "@/shared/domain/zotero/zotero.ts";
import { endZoteroConnection } from "./zotero-connection-store.ts";
import {
  beginZoteroSync,
  finishZoteroSync,
  insertZoteroPassage,
  type SentNote,
  type StartNote,
  type SyncedReference,
  type SyncStart,
} from "./zotero-passage-store.ts";

// How many times a sync reads an item again and resends its change when
// someone keeps changing the item in Zotero.
const SEND_ATTEMPTS = 3;

// A problem that stops a sync.
class SyncStop extends Error {
  readonly problem: SyncProblem;

  constructor(problem: SyncProblem, options?: ErrorOptions) {
    super(`Zotero sync stopped: ${problem}`, options);
    this.name = "SyncStop";
    this.problem = problem;
  }
}

// What the sync does with one pending checkmark change.
interface Change {
  readonly itemKey: string;
  readonly checked: boolean;
}

// What a sync has sent so far: kept outside the Zotero calls so that a
// failure partway still records it.
interface Sent {
  // Each item whose checkmark Zotero now has as asked.
  readonly confirmed: Map<string, boolean>;
  readonly skipped: Set<string>;
  // Each note Zotero now has as it waited, by its row's id.
  readonly notesSent: Map<string, SentNote>;
}

interface Sending extends Sent {
  readonly key: ZoteroKey;
  readonly collectionKey: string;
  readonly tag: string;
}

// The connection the owner's list syncs through: SyncStop when there is
// none, or it is to another Zotero account than the list's collection.
async function connectionFor(
  owner: UserId,
  zoteroUserId: string | undefined,
): Promise<ZoteroConnectionKey> {
  const key = await readZoteroKey(owner);
  if (key === undefined) {
    throw new SyncStop("access-ended");
  }
  if (zoteroUserId !== undefined && key.zoteroUserId !== zoteroUserId) {
    throw new SyncStop("other-account");
  }
  return key;
}

// The sync's problem for what Zotero answered; ends the owner's connection
// when Zotero refused the key.
async function problemOf(
  owner: UserId,
  key: ZoteroConnectionKey | undefined,
  error: unknown,
): Promise<SyncProblem> {
  if (error instanceof SyncStop) {
    return error.problem;
  }
  if (!(error instanceof ZoteroProblem)) {
    throw error;
  }
  if (error.kind === "access-ended") {
    if (key !== undefined) {
      await endZoteroConnection(owner, key.apiKey);
    }
    return "access-ended";
  }
  if (error.kind === "missing") {
    return "collection-missing";
  }
  return "zotero-unavailable";
}

function withCheckmark(
  tags: readonly ZoteroTag[],
  tag: string,
  checked: boolean,
): ZoteroTag[] {
  const others = tags.filter((each) => each.tag !== tag);
  if (checked) {
    return [...others, { tag }];
  }
  return others;
}

// Sends one change, reading the item again each time someone changed it
// first. Records the item as skipped when it left the collection.
async function sendChange(
  sending: Sending,
  change: Change,
  item: ZoteroItem | undefined,
  attempt: number,
): Promise<void> {
  if (item === undefined || !item.collections.includes(sending.collectionKey)) {
    sending.skipped.add(change.itemKey);
    return;
  }
  const has = item.tags.some(({ tag }) => tag === sending.tag);
  if (has === change.checked) {
    sending.confirmed.set(change.itemKey, change.checked);
    return;
  }
  const tags = withCheckmark(item.tags, sending.tag, change.checked);
  if ((await writeTags(sending.key, item, tags)) === "saved") {
    sending.confirmed.set(change.itemKey, change.checked);
    return;
  }
  if (attempt >= SEND_ATTEMPTS) {
    throw new ZoteroProblem("unavailable", { operation: "sendChange" });
  }
  await sendChange(
    sending,
    change,
    await readItem(sending.key, change.itemKey),
    attempt + 1,
  );
}

// A note's text as Zotero now has it, unless Zotero refused it for lack of
// permission: then SyncStop, without ending the connection, which still
// reads the library.
async function noteWrite<T>(write: () => Promise<T>): Promise<T> {
  try {
    return await write();
  } catch (error) {
    if (error instanceof ZoteroProblem && error.kind === "access-ended") {
      throw new SyncStop("no-write-access", { cause: error });
    }
    throw error;
  }
}

// Sends one waiting note: adds it to its item when Zotero has no note for
// it, else gives the note its text, reading the note again each time
// someone changed it first. Records the note's item as skipped when the
// item left the collection.
async function sendNote(
  sending: Sending,
  items: ReadonlyMap<string, ZoteroItem>,
  note: StartNote & { readonly pending: string },
  attempt: number,
): Promise<void> {
  if (!items.has(note.itemKey)) {
    sending.skipped.add(note.itemKey);
    return;
  }
  const html = noteHtml(note.pending);
  if (note.noteKey === undefined || note.version === undefined) {
    const created = await noteWrite(() =>
      createNote(sending.key, note.itemKey, html),
    );
    sending.notesSent.set(note.id, {
      noteKey: created.key,
      version: created.version,
      text: note.pending,
    });
    return;
  }
  const { noteKey, version } = note;
  const written = await noteWrite(() =>
    writeNote(sending.key, { key: noteKey, version }, html),
  );
  if (typeof written === "number") {
    sending.notesSent.set(note.id, {
      noteKey,
      version: written,
      text: note.pending,
    });
    return;
  }
  if (attempt >= SEND_ATTEMPTS) {
    throw new ZoteroProblem("unavailable", { operation: "sendNote" });
  }
  let now: ZoteroNote | undefined;
  if (written === "changed") {
    now = await readNote(sending.key, noteKey);
  }
  await sendNote(
    sending,
    items,
    { ...note, noteKey: now?.key, version: now?.version },
    attempt + 1,
  );
}

// The collection's notes, or undefined when Zotero won't show notes to the
// key, which still reads the library.
async function readNotesIfAllowed(
  key: ZoteroKey,
  collectionKey: string,
): Promise<ZoteroNote[] | undefined> {
  try {
    return await readCollectionNotes(key, collectionKey);
  } catch (error) {
    if (error instanceof ZoteroProblem && error.kind === "access-ended") {
      return;
    }
    throw error;
  }
}

function syncedReferences(
  items: readonly ZoteroItem[],
  checkmarkTag: string | undefined,
  confirmed: ReadonlyMap<string, boolean> = new Map(),
): SyncedReference[] {
  return inWorksCitedOrder(items).map((item) => {
    let checked: boolean | null = null;
    if (checkmarkTag !== undefined) {
      checked =
        confirmed.get(item.key) ??
        item.tags.some(({ tag }) => tag === checkmarkTag);
    }
    return {
      key: item.key,
      entry: item.entry,
      defaultCitationText: item.defaultCitationText,
      href: item.href,
      checked,
    };
  });
}

function waitingNotes(
  start: SyncStart,
): (StartNote & { readonly pending: string })[] {
  return start.notes.flatMap((note) => {
    const { pending } = note;
    if (pending === undefined) {
      return [];
    }
    return [{ ...note, pending }];
  });
}

async function readCollection(
  key: ZoteroKey,
  collectionKey: string,
): Promise<{
  readonly collectionName: string;
  readonly items: readonly ZoteroItem[];
  readonly notes: readonly ZoteroNote[] | undefined;
}> {
  return {
    collectionName: await readCollectionName(key, collectionKey),
    items: await readCollectionItems(key, collectionKey),
    notes: await readNotesIfAllowed(key, collectionKey),
  };
}

// Records each confirmed or skipped change before the next write can fail.
async function sendChanges(
  start: SyncStart,
  key: ZoteroConnectionKey,
  items: readonly ZoteroItem[],
  sent: Sent,
): Promise<void> {
  const tag = start.checkmarkTag;
  let changes: Change[] = [];
  if (tag !== undefined) {
    changes = start.references.flatMap(({ itemKey, pending }) => {
      if (pending === undefined) {
        return [];
      }
      return [{ itemKey, checked: pending }];
    });
  }
  const waiting = waitingNotes(start);
  if (changes.length === 0 && waiting.length === 0) {
    return;
  }
  if (!key.writeAccess) {
    throw new SyncStop("no-write-access");
  }
  const sending = {
    ...sent,
    key,
    collectionKey: start.collectionKey,
    tag: tag ?? "",
  };
  const byKey = new Map(items.map((item) => [item.key, item]));
  const marked = changes.reduce(
    (ready, change) =>
      ready.then(() =>
        sendChange(sending, change, byKey.get(change.itemKey), 1),
      ),
    Promise.resolve(),
  );
  await waiting.reduce(
    (ready, note) => ready.then(() => sendNote(sending, byKey, note, 1)),
    marked,
  );
}

// Syncs the owner's Zotero Collection list with its collection: reads its
// name and items, sends each pending checkmark change, and saves the
// result. "synced", or the problem that stopped it; "missing" when the list
// isn't the owner's.
async function syncZoteroPassage(
  owner: UserId,
  questId: GrimoireId,
  listId: PassageId,
  now: Clock = systemNow,
): Promise<"synced" | "missing" | SyncProblem> {
  const start = await beginZoteroSync(owner, questId, listId);
  if (start === "missing" || start === "already-syncing") {
    return start;
  }
  const sent: Sent = {
    confirmed: new Map(),
    skipped: new Set(),
    notesSent: new Map(),
  };
  let key: ZoteroConnectionKey | undefined;
  try {
    key = await connectionFor(owner, start.zoteroUserId);
    const { collectionName, items, notes } = await readCollection(
      key,
      start.collectionKey,
    );
    await sendChanges(start, key, items, sent);
    await finishZoteroSync(owner, start, {
      kind: "synced",
      syncedAt: now(),
      collectionName,
      items: syncedReferences(items, start.checkmarkTag, sent.confirmed),
      notes,
      ...sent,
    });
    return "synced";
  } catch (error) {
    let problem: SyncProblem = "zotero-unavailable";
    try {
      problem = await problemOf(owner, key, error);
    } finally {
      await finishZoteroSync(owner, start, {
        kind: "failed",
        clock: now,
        problem,
        ...sent,
      });
    }
    return problem;
  }
}

// Imports the collection from the owner's connected Zotero library, with
// its items' notes, as a new list at the end of their quest, checkable
// through the tag if one is given. The list's id, or the problem that stopped the import; "missing"
// when the quest isn't the owner's.
async function importZoteroCollection(
  owner: UserId,
  questId: GrimoireId,
  source: {
    readonly collectionKey: string;
    readonly checkmarkTag: string | undefined;
  },
  now: Clock = systemNow,
): Promise<PassageId | PassageNameConflict | "missing" | SyncProblem> {
  let key: ZoteroConnectionKey | undefined;
  try {
    key = await connectionFor(owner, undefined);
    if (source.checkmarkTag !== undefined && !key.writeAccess) {
      return "no-write-access";
    }
    const { collectionName, items, notes } = await readCollection(
      key,
      source.collectionKey,
    );
    const listId = await insertZoteroPassage(
      owner,
      questId,
      {
        zoteroUserId: key.zoteroUserId,
        collectionKey: source.collectionKey,
        collectionName,
        checkmarkTag: source.checkmarkTag,
      },
      {
        items: syncedReferences(items, source.checkmarkTag),
        notes: notes ?? [],
        syncedAt: now(),
      },
    );
    return listId ?? "missing";
  } catch (error) {
    return problemOf(owner, key, error);
  }
}

export { importZoteroCollection, syncZoteroPassage };
