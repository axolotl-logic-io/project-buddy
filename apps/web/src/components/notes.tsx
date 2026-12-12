"use client";

import {
  type JSX,
  type MouseEvent,
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { AddNoteButton, NoteEditor } from "@/components/ui/note-editor.tsx";
import { NoteBody, NoteEntry, NoteList } from "@/components/ui/note-list.tsx";
import type { QuestId } from "@/ids.ts";
import type { ListId } from "@/lists/list.ts";
import { NOTE_MAX } from "@/notes/plain-note.ts";
import { ZOTERO_COPY } from "@/ui/copy/zotero.ts";
import type { ZoteroReferenceId } from "@/zotero/zotero.ts";
import { saveZoteroNoteAction } from "@/zotero/zotero-actions.ts";
import type { ZoteroReferenceNote } from "@/zotero/zotero-list-store.ts";

const COPY: typeof ZOTERO_COPY.notes = ZOTERO_COPY.notes;

interface MarginNotes {
  readonly place: {
    readonly questId: QuestId;
    readonly listId: ListId;
    readonly referenceId: ZoteroReferenceId;
  };
  readonly entry: string;
  readonly notes: readonly ZoteroReferenceNote[];
  readonly numerals: readonly string[];
  readonly open: boolean;
}

function Notes(subject: MarginNotes): JSX.Element | null {
  const rootRef = useRef<HTMLElement | null>(null);
  const focusRef = useRef<string | undefined>(undefined);
  const [editor, setEditor] = useState<ZoteroReferenceNote | "new" | undefined>(
    undefined,
  );
  const busy = editor !== undefined;
  const { notes, open } = subject;
  const attach = useCallback((node: HTMLElement | null): void => {
    rootRef.current = node;
  }, []);
  useLayoutEffect(() => {
    if (busy || focusRef.current === undefined) {
      return;
    }
    const root = rootRef.current;
    const target = root?.querySelector<HTMLElement>(
      `[data-note-focus="${focusRef.current}"]`,
    );
    (
      target ?? root?.querySelector<HTMLElement>('[data-note-focus="add"]')
    )?.focus();
    focusRef.current = undefined;
  });
  const add = useCallback((): void => {
    setEditor("new");
  }, []);
  const edit = useCallback(
    (event: MouseEvent<HTMLButtonElement>): void => {
      const { noteFocus } = event.currentTarget.dataset;
      setEditor(notes.find(({ id }) => id === noteFocus));
    },
    [notes],
  );
  const stop = useCallback((): void => {
    focusRef.current = "add";
    if (editor !== undefined && editor !== "new") {
      focusRef.current = editor.id;
    }
    setEditor(undefined);
  }, [editor]);
  const save = useCallback(
    async (text: string) => {
      let noteId: ZoteroReferenceNote["id"] | undefined;
      if (editor !== undefined && editor !== "new" && "waiting" in editor) {
        noteId = editor.id;
      }
      return await saveZoteroNoteAction({ ...subject.place, noteId }, text);
    },
    [editor, subject.place],
  );
  let visible: readonly ZoteroReferenceNote[] = notes;
  if (
    editor !== undefined &&
    editor !== "new" &&
    !notes.some(({ id }) => id === editor.id)
  ) {
    visible = [...notes, editor];
  }
  function form(initial: string): JSX.Element {
    return (
      <NoteEditor
        initial={initial}
        label={COPY.field(subject.entry)}
        onSave={save}
        onDone={stop}
        copy={COPY}
        maxLength={NOTE_MAX}
      />
    );
  }
  function row(note: ZoteroReferenceNote, index: number): JSX.Element {
    if (editor !== undefined && editor !== "new" && editor.id === note.id) {
      return <NoteEntry key={note.id}>{form(editor.text)}</NoteEntry>;
    }
    const numeral = subject.numerals[index] ?? "";
    let sync = <span>{COPY.inZotero}</span>;
    if (note.waiting) {
      sync = <span className="italic">{COPY.waiting}</span>;
    }
    return (
      <NoteEntry key={note.id}>
        <span className="font-(family-name:--initial-font) text-(color:--rubric) absolute -start-note-key top-0 font-semibold text-xs not-italic leading-snug">
          <span aria-hidden="true">{numeral}</span>
          <span className="sr-only">{COPY.key(numeral)}</span>
        </span>
        <NoteBody
          text={note.text}
          metadata={
            <>
              {note.author !== undefined && <span>{note.author}</span>}
              {sync}
              {open && note.editable === true && (
                <button
                  type="button"
                  className="min-h-6 cursor-pointer border-0 bg-transparent p-0 text-muted text-xs underline underline-offset-2 hover:text-foreground disabled:opacity-60"
                  onClick={edit}
                  aria-label={COPY.editFor(numeral)}
                  data-note-focus={note.id}
                  disabled={busy}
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
  if (!open && visible.length === 0 && editor === undefined) {
    return null;
  }
  return (
    <div
      ref={attach}
      className="flex @works/works:w-64 @works/works:flex-none basis-full flex-col gap-2 @works/works:ps-4 ps-zotero-notes @works/works:pt-0 pt-1"
    >
      {visible.length > 0 && (
        <NoteList aria-label={COPY.heading} variant="margin">
          {visible.map(row)}
        </NoteList>
      )}
      {editor === "new" && form("")}
      {open && editor !== "new" && (
        <AddNoteButton
          compact={notes.length > 0}
          aria-label={COPY.addFor(subject.entry)}
          data-note-focus="add"
          disabled={busy}
          onClick={add}
        >
          {COPY.add}
        </AddNoteButton>
      )}
    </div>
  );
}

export { Notes };
