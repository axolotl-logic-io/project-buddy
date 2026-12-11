"use client";

import { type JSX, useCallback, useState } from "react";
import { AddNoteButton, NoteEditor } from "@/components/ui/note-editor.tsx";
import { NoteBody, NoteEntry, NoteList } from "@/components/ui/note-list.tsx";
import type { QuestId } from "@/ids.ts";
import type { ListId } from "@/lists/list.ts";
import { NOTE_MAX, type NoteSaveResult } from "@/notes/plain-note.ts";
import { ZOTERO_COPY } from "@/ui/copy/zotero.ts";
import type { ZoteroNoteId, ZoteroReferenceId } from "@/zotero/zotero.ts";
import { saveZoteroNoteAction } from "@/zotero/zotero-actions.ts";
import type { ZoteroReferenceNote } from "@/zotero/zotero-list-store.ts";

const COPY: typeof ZOTERO_COPY.notes = ZOTERO_COPY.notes;

// Where a note is saved: its reference, and the note itself unless it is
// new.
interface NotePlace {
  readonly questId: QuestId;
  readonly listId: ListId;
  readonly referenceId: ZoteroReferenceId;
  readonly noteId: ZoteroNoteId | undefined;
}

function ReferenceNoteEditor({
  place,
  initial,
  label,
  onDone,
}: {
  readonly place: NotePlace;
  readonly initial: string;
  readonly label: string;
  readonly onDone: () => void;
}): JSX.Element {
  const save = useCallback(
    (text: string): Promise<NoteSaveResult> =>
      saveZoteroNoteAction(place, text),
    [place],
  );
  return (
    <NoteEditor
      initial={initial}
      label={label}
      onDone={onDone}
      onSave={save}
      copy={COPY}
      maxLength={NOTE_MAX}
    />
  );
}

// One note in the margin: its rubric numeral, its text, and who wrote it
// and whether it waits for a sync.
function MarginNote({
  note,
  numeral,
  onEdit,
}: {
  readonly note: ZoteroReferenceNote;
  readonly numeral: string;
  readonly onEdit: ((id: ZoteroNoteId) => void) | undefined;
}): JSX.Element {
  const edit = useCallback((): void => onEdit?.(note.id), [note.id, onEdit]);
  let status = COPY.inZotero;
  let statusClass = "";
  if (note.waiting) {
    statusClass = "italic";
    status = COPY.waiting;
  }
  return (
    <NoteEntry>
      <span className="font-(family-name:--initial-font) text-(color:--rubric) absolute -start-note-key top-0 font-semibold text-xs not-italic leading-snug">
        <span aria-hidden="true">{numeral}</span>
        <span className="sr-only">{COPY.key(numeral)}</span>
      </span>
      <NoteBody
        text={note.text}
        metadata={
          <>
            {note.author !== undefined && <span>{note.author}</span>}
            <span className={statusClass}>{status}</span>
            {onEdit !== undefined && note.editable && (
              <button
                type="button"
                className="min-h-6 cursor-pointer border-0 bg-transparent p-0 text-muted text-xs underline underline-offset-2 hover:text-foreground"
                onClick={edit}
                aria-label={COPY.editFor(numeral)}
              >
                {COPY.edit}
              </button>
            )}
          </>
        }
      />
    </NoteEntry>
  );
}

// A reference's notes, keyed by the rubric numerals beside its entry, and
// a way to add one. Everyone in the quest may add and edit plain notes
// while the list is open; each waits for the owner's next sync.
function ReferenceNotes({
  place,
  entry,
  notes,
  numerals,
  open,
}: {
  readonly place: Omit<NotePlace, "noteId">;
  // The entry's text, which names its field.
  readonly entry: string;
  readonly notes: readonly ZoteroReferenceNote[];
  readonly numerals: readonly string[];
  readonly open: boolean;
}): JSX.Element | null {
  const [editing, setEditing] = useState<ZoteroNoteId | "new" | undefined>();
  const stop = useCallback((): void => {
    setEditing(undefined);
  }, []);
  const add = useCallback((): void => {
    setEditing("new");
  }, []);
  let onEdit: ((id: ZoteroNoteId) => void) | undefined;
  if (open) {
    onEdit = setEditing;
  }
  if (notes.length === 0 && !open) {
    return null;
  }
  return (
    <div className="flex @works/works:w-64 @works/works:flex-none basis-full flex-col gap-2 @works/works:ps-4 ps-zotero-notes @works/works:pt-0 pt-1">
      {notes.length > 0 && (
        <NoteList aria-label={COPY.heading}>
          {notes.map((note, index) => {
            const numeral = numerals[index] ?? "";
            if (editing === note.id) {
              return (
                <NoteEntry key={note.id}>
                  <ReferenceNoteEditor
                    place={{ ...place, noteId: note.id }}
                    initial={note.text}
                    label={COPY.field(entry)}
                    onDone={stop}
                  />
                </NoteEntry>
              );
            }
            return (
              <MarginNote
                key={note.id}
                note={note}
                numeral={numeral}
                onEdit={onEdit}
              />
            );
          })}
        </NoteList>
      )}
      {editing === "new" && (
        <ReferenceNoteEditor
          place={{ ...place, noteId: undefined }}
          initial=""
          label={COPY.field(entry)}
          onDone={stop}
        />
      )}
      {open && editing !== "new" && (
        <AddNoteButton
          compact={notes.length > 0}
          onClick={add}
          aria-label={COPY.addFor(entry)}
        >
          {COPY.add}
        </AddNoteButton>
      )}
    </div>
  );
}

export { ReferenceNotes };
