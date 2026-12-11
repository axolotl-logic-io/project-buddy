"use client";

import {
  type JSX,
  useCallback,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { LocalTime } from "@/components/local-time.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Alert, FormStatus } from "@/components/ui/form-message.tsx";
import { AddNoteButton, NoteEditor } from "@/components/ui/note-editor.tsx";
import { NoteBody, NoteEntry, NoteList } from "@/components/ui/note-list.tsx";
import { Heading } from "@/components/ui/typography.tsx";
import { useQuestAction } from "@/components/use-quest-action.ts";
import type { QuestId } from "@/ids.ts";
import type { ListItemId } from "@/lists/list-item.ts";
import type {
  ListItemNote,
  ListItemNoteChange,
  ListItemNoteId,
} from "@/lists/list-item-note.ts";
import { changeListItemNoteAction } from "@/lists/list-item-note-actions.ts";
import type { NoteSaveResult } from "@/notes/plain-note.ts";
import { LIST_ITEM_NOTES_COPY as COPY } from "@/ui/copy/list-item-notes.ts";

type NoteTarget = Pick<ListItemNote, "id" | "revision">;
type Editor = "new" | ListItemNote;
type Focus = "add" | "undo" | ListItemNoteId;

function MarginNote({
  note,
  index,
  busy,
  onEdit,
  onRemove,
}: {
  readonly note: ListItemNote;
  readonly index: number;
  readonly busy: boolean;
  readonly onEdit: (note: ListItemNote) => void;
  readonly onRemove: (note: NoteTarget) => void;
}): JSX.Element {
  const edit = useCallback((): void => {
    onEdit(note);
  }, [note, onEdit]);
  const remove = useCallback((): void => {
    onRemove({ id: note.id, revision: note.revision });
  }, [note.id, note.revision, onRemove]);
  return (
    <>
      <NoteBody
        item={true}
        text={note.text}
        metadata={
          <>
            {note.author !== null && <span>{note.author}</span>}
            {note.editedAt !== null && <span>{COPY.edited}</span>}
            <LocalTime
              dateTime={note.editedAt ?? note.createdAt}
              detail="minute"
            />
          </>
        }
      />
      <div className="flex flex-wrap items-center">
        <Button
          variant="quiet"
          aria-label={COPY.editFor(index + 1)}
          onClick={edit}
          disabled={busy}
          data-note-focus={note.id}
        >
          {COPY.edit}
        </Button>
        <Button
          variant="quiet"
          aria-label={COPY.removeFor(index + 1)}
          onClick={remove}
          disabled={busy}
        >
          {COPY.remove}
        </Button>
      </div>
    </>
  );
}

function ListItemNotes({
  questId,
  itemId,
  notes,
  heading,
}: {
  readonly questId: QuestId;
  readonly itemId: ListItemId;
  readonly notes: readonly ListItemNote[];
  readonly heading: string;
}): JSX.Element {
  const headingId = useId();
  const [editor, setEditor] = useState<Editor | undefined>();
  const [removed, setRemoved] = useState<ListItemNoteId>();
  const [status, setStatus] = useState<string | undefined>(undefined);
  const focusRef = useRef<Focus | undefined>(undefined);
  const sectionRef = useRef<HTMLElement>(null);
  const {
    start,
    busy,
    status: changeStatus,
    problem,
    undoVersion,
  } = useQuestAction(changeListItemNoteAction, COPY.failed);
  const add = useCallback((): void => {
    setEditor("new");
    setStatus(undefined);
  }, []);
  const stop = useCallback((): void => {
    if (editor === "new") {
      focusRef.current = "add";
    } else {
      focusRef.current = editor?.id;
    }
    setEditor(undefined);
  }, [editor]);
  useLayoutEffect(() => {
    if (focusRef.current === undefined || editor !== undefined || busy) {
      return;
    }
    const root = sectionRef.current;
    const target = root?.querySelector<HTMLElement>(
      `[data-note-focus="${focusRef.current}"]`,
    );
    if (target === null) {
      root?.querySelector<HTMLElement>('[data-note-focus="add"]')?.focus();
    } else {
      target?.focus();
    }
    focusRef.current = undefined;
  });
  const save = useCallback<(text: string) => Promise<NoteSaveResult>>(
    async (text) => {
      if (editor === undefined) {
        return { ok: false, message: COPY.missing };
      }
      let change: ListItemNoteChange = { kind: "add", text };
      if (editor !== "new") {
        change = {
          kind: "edit",
          id: editor.id,
          revision: editor.revision,
          text,
        };
      }
      const result = await changeListItemNoteAction({
        questId,
        itemId,
        change,
      });
      if (result.kind === "problem") {
        return { ok: false, message: result.text };
      }
      setRemoved(undefined);
      setStatus(COPY.saved);
      return { ok: true };
    },
    [editor, itemId, questId],
  );
  const remove = useCallback(
    (note: NoteTarget): void => {
      setStatus(undefined);
      start(
        { questId, itemId, change: { ...note, kind: "remove" } },
        {
          savedStatus: COPY.removed,
          keep: (): void => {
            focusRef.current = "undo";
            setRemoved(note.id);
          },
        },
      );
    },
    [itemId, questId, start],
  );
  const undo = useCallback((): void => {
    if (removed === undefined || undoVersion === undefined) {
      return;
    }
    start(
      {
        questId,
        itemId,
        change: { kind: "undo", id: removed, revision: undoVersion },
      },
      {
        savedStatus: COPY.restored,
        keep: (): void => {
          focusRef.current = removed;
          setRemoved(undefined);
        },
        refused: (): void => {
          focusRef.current = "add";
          setRemoved(undefined);
        },
      },
    );
  }, [itemId, questId, removed, start, undoVersion]);
  let visibleNotes = notes;
  if (
    editor !== undefined &&
    editor !== "new" &&
    !notes.some(({ id }) => id === editor.id)
  ) {
    // Keep a draft open if the same note was removed on another device.
    visibleNotes = [...notes, editor];
  }
  return (
    <section
      ref={sectionRef}
      className="mt-1 grid min-w-0 gap-3 border-line border-t pt-4"
      aria-labelledby={headingId}
    >
      <Heading as="h3" id={headingId}>
        {heading}
      </Heading>
      <FormStatus
        actions={
          removed !== undefined &&
          undoVersion !== undefined && (
            <Button
              variant="secondary"
              onClick={undo}
              disabled={busy || editor !== undefined}
              data-note-focus="undo"
            >
              {COPY.undo}
            </Button>
          )
        }
      >
        {status ?? changeStatus}
      </FormStatus>
      {problem !== undefined && status === undefined && (
        <Alert>{problem}</Alert>
      )}
      {visibleNotes.length === 0 && (
        <p className="text-muted text-sm">{COPY.empty}</p>
      )}
      {visibleNotes.length > 0 && (
        <NoteList variant="item">
          {visibleNotes.map((note, index) => (
            <NoteEntry key={note.id}>
              {editor !== "new" && editor?.id === note.id && (
                <NoteEditor
                  item={true}
                  initial={editor.text}
                  label={COPY.field}
                  onSave={save}
                  onDone={stop}
                  copy={COPY}
                />
              )}
              {(editor === "new" || editor?.id !== note.id) && (
                <MarginNote
                  note={note}
                  index={index}
                  busy={busy || editor !== undefined}
                  onEdit={setEditor}
                  onRemove={remove}
                />
              )}
            </NoteEntry>
          ))}
        </NoteList>
      )}
      {editor === "new" && (
        <NoteEditor
          item={true}
          initial=""
          label={COPY.field}
          onSave={save}
          onDone={stop}
          copy={COPY}
        />
      )}
      {editor !== "new" && (
        <AddNoteButton
          item={true}
          aria-label={COPY.add}
          onClick={add}
          disabled={busy || editor !== undefined}
          data-note-focus="add"
        >
          {COPY.add}
        </AddNoteButton>
      )}
    </section>
  );
}

export { ListItemNotes };
