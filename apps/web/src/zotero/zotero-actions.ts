"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { linkOrigin } from "@/accounts/emailed-link.ts";
import { requireUser } from "@/auth/current-user.ts";
import { AppError } from "@/errors/app-error.ts";
import { QUEST_ID, type QuestId, type UserId } from "@/ids.ts";
import { LIST_ID, LIST_WORD, type ListId } from "@/lists/list.ts";
import type { ListNameConflict } from "@/lists/list-name-store.ts";
import { NOTE_TEXT } from "@/notes/plain-note.ts";
import { getQuest } from "@/quests/store.ts";
import { LISTS_COPY } from "@/ui/copy/lists.ts";
import { ZOTERO_COPY } from "@/ui/copy/zotero.ts";
import {
  CHECKMARK_TAG,
  REFERENCE_CHANGE,
  type ReferenceChange,
  SYNC_PROBLEM,
  type SyncProblem,
  ZOTERO_KEY,
  ZOTERO_NOTE_ID,
  ZOTERO_REFERENCE_ID,
} from "./zotero.ts";
import {
  beginZoteroConnection,
  disconnectZotero,
} from "./zotero-connection.ts";
import {
  buryZoteroReference,
  discardZoteroChanges,
  markZoteroReference,
  moveZoteroReference,
  removeZoteroList,
  saveZoteroListSettings,
  saveZoteroNote,
} from "./zotero-list-store.ts";
import { importZoteroCollection, syncZoteroList } from "./zotero-sync.ts";

// What a Zotero form shows once it was sent: the values it was sent with,
// when they stay for another try, and what happened.
interface ZoteroFormState {
  readonly draft?: Partial<Record<string, string>>;
  readonly error?: string;
  readonly saved?: string;
}

// What a Zotero button shows once it was pressed.
interface ZoteroResult {
  readonly ok: boolean;
  readonly message?: string;
}

const CHECKBOX = z
  .literal("on")
  .optional()
  .transform((value) => value === "on");

const CONNECT_FORM = z.object({
  questId: QUEST_ID,
  // The section of the quest's page to come back to: setup or a list.
  section: z.union([z.literal("zotero"), LIST_ID]),
  write: CHECKBOX,
});

const CREATE_FORM = z.object({
  questId: QUEST_ID,
  collectionKey: ZOTERO_KEY,
  checkable: CHECKBOX,
  tag: z.string().optional(),
});

const SETTINGS_FORM = z.object({
  questId: QUEST_ID,
  listId: LIST_ID,
  name: LIST_WORD,
  checkable: CHECKBOX,
  tag: z.string().optional(),
});

const LIST_ARGUMENTS = z.object({ questId: QUEST_ID, listId: LIST_ID });

const REFERENCE_ARGUMENTS = LIST_ARGUMENTS.extend({
  referenceId: ZOTERO_REFERENCE_ID,
});

const REFERENCE_CHANGE_ARGUMENTS = LIST_ARGUMENTS.extend({
  change: REFERENCE_CHANGE,
});
const NOTE_ARGUMENTS = REFERENCE_ARGUMENTS.extend({
  noteId: ZOTERO_NOTE_ID.optional(),
  text: NOTE_TEXT,
});

function draftOf(form: FormData): Record<string, string> {
  const draft: Record<string, string> = {};
  for (const [key, value] of form) {
    if (typeof value === "string") {
      draft[key] = value;
    }
  }
  return draft;
}

// Whether the user owns the quest: only its owner sets up its lists.
async function owns(user: UserId, questId: QuestId): Promise<boolean> {
  const quest = await getQuest(user, questId);
  return quest !== undefined && quest.sharing.kind !== "joined";
}

function listPath(questId: QuestId, section: string): string {
  return `/quests/${questId}?section=${section}`;
}

// The tag a checkable form names, undefined when it isn't checkable, or
// null when it names none.
function tagOf(
  checkable: boolean,
  tag: string | undefined,
): string | undefined | null {
  if (!checkable) {
    return undefined;
  }
  return CHECKMARK_TAG.safeParse(tag).data ?? null;
}

async function withAppErrorMessage<T>(
  draft: Record<string, string>,
  run: () => Promise<T>,
): Promise<T | ZoteroFormState> {
  try {
    return await run();
  } catch (error) {
    if (error instanceof AppError) {
      return { draft, error: error.message };
    }
    throw error;
  }
}

// Sends the quest's owner to Zotero to approve access to their personal
// library, asking for permission to change it when write is on. Zotero
// sends them back to the section they came from.
async function connectZoteroAction(
  _previous: ZoteroFormState,
  form: FormData,
): Promise<ZoteroFormState> {
  const user = await requireUser();
  const input = CONNECT_FORM.safeParse(draftOf(form));
  if (!(input.success && (await owns(user.id, input.data.questId)))) {
    return { error: ZOTERO_COPY.settings.unavailable };
  }
  const { questId, section, write } = input.data;
  const started = await beginZoteroConnection(user.id, {
    origin: linkOrigin(await headers()),
    returnTo: listPath(questId, section),
    write,
  });
  if (started.kind !== "authorize") {
    return { error: ZOTERO_COPY.problems[started.kind] };
  }
  redirect(started.url);
}

// Imports the chosen collection as a new list at the end of the owner's
// quest, then opens it. A failed import keeps the choices for another try.
async function createZoteroListAction(
  _previous: ZoteroFormState,
  form: FormData,
): Promise<ZoteroFormState> {
  const user = await requireUser();
  const draft = draftOf(form);
  const input = CREATE_FORM.safeParse(draft);
  if (!input.success) {
    return { draft, error: ZOTERO_COPY.setup.chooseCollection };
  }
  const { questId, collectionKey, checkable } = input.data;
  const checkmarkTag = tagOf(checkable, input.data.tag);
  if (checkmarkTag === null) {
    return { draft, error: ZOTERO_COPY.setup.tagProblem };
  }
  const outcome = await withAppErrorMessage(
    draft,
    async (): Promise<ListId | ListNameConflict | "missing" | SyncProblem> => {
      if (!(await owns(user.id, questId))) {
        return "missing";
      }
      return importZoteroCollection(user.id, questId, {
        collectionKey,
        checkmarkTag,
      });
    },
  );
  if (typeof outcome !== "string") {
    if ("kind" in outcome) {
      return { draft, error: LISTS_COPY.nameTaken(outcome) };
    }
    return outcome;
  }
  if (outcome === "missing") {
    return { draft, error: ZOTERO_COPY.settings.unavailable };
  }
  const problem = SYNC_PROBLEM.safeParse(outcome).data;
  if (problem !== undefined) {
    return { draft, error: ZOTERO_COPY.problems[problem] };
  }
  redirect(listPath(questId, outcome));
}

// Validates the button's input and translates each store outcome into
// feedback. An undefined message means the action succeeded.
async function zoteroResult<Input, Outcome extends string>(
  schema: z.ZodType<Input>,
  raw: unknown,
  run: (user: UserId, input: Input) => Promise<Outcome>,
  messages: Record<NoInfer<Outcome>, string | undefined> & {
    readonly invalid?: string;
  },
): Promise<ZoteroResult> {
  const { id: user } = await requireUser();
  const input = schema.safeParse(raw);
  if (!input.success) {
    return {
      ok: false,
      message: messages.invalid ?? ZOTERO_COPY.settings.unavailable,
    };
  }
  try {
    const message = messages[await run(user, input.data)];
    if (message !== undefined) {
      return { ok: false, message };
    }
    return { ok: true };
  } catch (error) {
    if (error instanceof AppError) {
      return { ok: false, message: error.message };
    }
    throw error;
  }
}

// Syncs the owner's Zotero Collection list with its collection.
async function syncZoteroListAction(
  questId: string,
  listId: string,
): Promise<ZoteroResult> {
  return await zoteroResult(
    LIST_ARGUMENTS,
    { questId, listId },
    (user, where) => syncZoteroList(user, where.questId, where.listId),
    {
      ...ZOTERO_COPY.problems,
      synced: undefined,
      missing: ZOTERO_COPY.settings.unavailable,
    },
  );
}

// Saves a reference's checkmark, Burial or position in its list.
async function changeZoteroReferenceAction(
  questId: string,
  listId: string,
  change: ReferenceChange,
): Promise<ZoteroResult> {
  return await zoteroResult(
    REFERENCE_CHANGE_ARGUMENTS,
    { questId, listId, change },
    async (user, input) => {
      const edit = input.change;
      const where = {
        questId: input.questId,
        listId: input.listId,
        referenceId: edit.id,
      };
      if (edit.kind === "mark") {
        return markZoteroReference(user, where, edit.checked);
      }
      let outcome: "saved" | "unchanged" | "missing";
      if (edit.kind === "move") {
        outcome = await moveZoteroReference(user, where, edit.before);
      } else {
        outcome = await buryZoteroReference(user, where, edit.buried);
      }
      if (outcome === "missing") {
        return "reference-gone";
      }
      return outcome;
    },
    {
      saved: undefined,
      unchanged: undefined,
      missing: ZOTERO_COPY.settings.unavailable,
      "reference-gone": ZOTERO_COPY.list.referenceGone,
      closed: ZOTERO_COPY.list.marksClosed,
    },
  );
}

// Saves the user's note on a reference, new or edited, as a note the
// list's next sync sends to Zotero.
async function saveZoteroNoteAction(
  where: {
    readonly questId: string;
    readonly listId: string;
    readonly referenceId: string;
    readonly noteId: string | undefined;
  },
  text: string,
): Promise<ZoteroResult> {
  return await zoteroResult(
    NOTE_ARGUMENTS,
    { ...where, text },
    (user, place) => saveZoteroNote(user, place, place.text),
    {
      saved: undefined,
      missing: ZOTERO_COPY.settings.unavailable,
      closed: ZOTERO_COPY.notes.closed,
      formatted: ZOTERO_COPY.notes.formatted,
      invalid: ZOTERO_COPY.notes.problem,
    },
  );
}

// Saves the owner's list name and checkmark tag.
async function saveZoteroListSettingsAction(
  _previous: ZoteroFormState,
  form: FormData,
): Promise<ZoteroFormState> {
  const user = await requireUser();
  const draft = draftOf(form);
  const input = SETTINGS_FORM.safeParse(draft);
  if (!input.success) {
    return { draft, error: ZOTERO_COPY.setup.tagProblem };
  }
  const { questId, listId, name, checkable } = input.data;
  const checkmarkTag = tagOf(checkable, input.data.tag);
  if (checkmarkTag === null) {
    return { draft, error: ZOTERO_COPY.setup.tagProblem };
  }
  const outcome = await withAppErrorMessage(draft, () =>
    saveZoteroListSettings(
      user.id,
      { questId, listId },
      { name, checkmarkTag },
    ),
  );
  if (typeof outcome !== "string") {
    if ("kind" in outcome) {
      return { draft, error: LISTS_COPY.nameTaken(outcome) };
    }
    return outcome;
  }
  if (outcome === "missing") {
    return { draft, error: ZOTERO_COPY.settings.unavailable };
  }
  if (outcome === "pending") {
    return { draft, error: ZOTERO_COPY.settings.pending };
  }
  if (outcome === "needs-write") {
    return { draft, error: ZOTERO_COPY.setup.needsWrite };
  }
  return { saved: ZOTERO_COPY.settings.saved };
}

// Drops the waiting checkmark changes in the owner's list.
async function discardZoteroChangesAction(
  questId: string,
  listId: string,
): Promise<ZoteroResult> {
  const user = await requireUser();
  const input = LIST_ARGUMENTS.safeParse({ questId, listId });
  if (
    !(
      input.success &&
      (await discardZoteroChanges(
        user.id,
        input.data.questId,
        input.data.listId,
      ))
    )
  ) {
    return { ok: false, message: ZOTERO_COPY.settings.unavailable };
  }
  return { ok: true, message: ZOTERO_COPY.settings.discarded };
}

// Removes the owner's Zotero Collection list, then opens the quest.
async function removeZoteroListAction(
  questId: string,
  listId: string,
): Promise<ZoteroResult> {
  const user = await requireUser();
  const input = LIST_ARGUMENTS.safeParse({ questId, listId });
  if (
    !(
      input.success &&
      (await removeZoteroList(user.id, input.data.questId, input.data.listId))
    )
  ) {
    return { ok: false, message: ZOTERO_COPY.settings.unavailable };
  }
  redirect(`/quests/${input.data.questId}`);
}

// Ends the user's Zotero connection and revokes its key.
async function disconnectZoteroAction(): Promise<ZoteroResult> {
  const user = await requireUser();
  await disconnectZotero(user.id);
  return { ok: true };
}

export {
  changeZoteroReferenceAction,
  connectZoteroAction,
  createZoteroListAction,
  discardZoteroChangesAction,
  disconnectZoteroAction,
  removeZoteroListAction,
  saveZoteroListSettingsAction,
  saveZoteroNoteAction,
  syncZoteroListAction,
};
