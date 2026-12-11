"use client";

import {
  type JSX,
  useCallback,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { MenuAction } from "@/components/ui/actions-menu.tsx";
import {
  AddListItem,
  EditableList,
  EditableListRow,
  EditableListScope,
} from "@/components/ui/editable-list.tsx";
import type { EditorOptions } from "@/components/ui/editable-list-contract.ts";
import { FieldHint } from "@/components/ui/field-hint.tsx";
import { Alert } from "@/components/ui/form-message.tsx";
import { parseTextList } from "@/components/ui/text-list-value.ts";
import { TEXT_LIST_COPY } from "@/ui/copy/text-list.ts";

interface TextRow {
  readonly id: string;
  readonly text: string;
}

function rowsFor(value: string, prefix: string): TextRow[] {
  return parseTextList(value).map((text, index) => ({
    id: `${prefix}-saved-${index}`,
    text,
  }));
}

// The mark before a row: its place in the list, or a bullet.
function RowMarker({
  marker,
  place,
}: {
  readonly marker: "number" | "bullet";
  readonly place: number;
}): JSX.Element {
  if (marker === "number") {
    return (
      <span
        data-text-list-marker=""
        className="min-w-5 py-2.5 font-bold font-heading text-muted tabular-nums"
      >
        {TEXT_LIST_COPY.number(place)}
      </span>
    );
  }
  return (
    <span
      aria-hidden="true"
      className="min-w-5 py-2.5 font-bold font-heading text-muted tabular-nums"
      data-text-list-marker=""
    >
      {TEXT_LIST_COPY.bullet}
    </span>
  );
}

function TextRowEditor({
  row,
  marker,
  place,
  editor,
  removeAllowed,
  edit,
  remove,
}: {
  readonly row: TextRow;
  readonly marker: "number" | "bullet";
  readonly place: number;
  readonly editor: EditorOptions;
  readonly removeAllowed: boolean;
  readonly edit: (id: string, text: string) => Promise<boolean>;
  readonly remove: (id: string) => void;
}): JSX.Element {
  const save = useCallback(
    (text: string): Promise<boolean> => edit(row.id, text),
    [edit, row.id],
  );
  const drop = useCallback((): void => {
    remove(row.id);
  }, [remove, row.id]);
  return (
    <EditableListRow
      id={row.id}
      text={row.text}
      editor={editor}
      editLabel={TEXT_LIST_COPY.edit}
      actionsLabel={TEXT_LIST_COPY.actions(row.text)}
      onSave={save}
      disabled={false}
      leading={<RowMarker marker={marker} place={place} />}
    >
      <MenuAction icon="trash" onSelect={drop} disabled={!removeAllowed}>
        {TEXT_LIST_COPY.remove}
      </MenuAction>
    </EditableListRow>
  );
}

// An editable list stored with the surrounding form. Row edits change its
// draft only. marker numbers the rows, for a list whose order matters, or
// bullets them.
function TextListField({
  name,
  label,
  hint,
  marker = "bullet",
  value,
  maxLength,
  maxItems,
  error,
  onChange,
}: {
  readonly name: string;
  readonly label: string;
  readonly hint: string;
  readonly marker?: "number" | "bullet";
  readonly value: string;
  readonly maxLength: number;
  readonly maxItems: number;
  readonly error?: string | undefined;
  readonly onChange: (name: string, value: string) => void;
}): JSX.Element {
  const legendRef = useRef<HTMLLegendElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listId = useId();
  const [rows, setRows] = useState(() => rowsFor(value, listId));
  const rowsRef = useRef(rows);
  useLayoutEffect(() => {
    rowsRef.current = rows;
  }, [rows]);
  const [seen, setSeen] = useState(value);
  const rowCounterRef = useRef(0);
  if (seen !== value) {
    const next = rowsFor(value, listId);
    setSeen(value);
    setRows(next);
  }
  const commit = useCallback(
    (next: TextRow[]): void => {
      const encoded = JSON.stringify(next.map((row) => row.text));
      if (inputRef.current !== null) {
        inputRef.current.value = encoded;
      }
      rowsRef.current = next;
      setRows(next);
      setSeen(encoded);
      onChange(name, encoded);
    },
    [name, onChange],
  );
  const editor: EditorOptions = {
    label: TEXT_LIST_COPY.entry,
    save: TEXT_LIST_COPY.save,
    cancel: TEXT_LIST_COPY.cancel,
    placeholder: TEXT_LIST_COPY.entry,
    maxLength,
    validate: (text: string): { text: string } | { problem: string } => {
      const trimmed = text.trim();
      if (trimmed.length === 0 || trimmed.length > maxLength) {
        return { problem: TEXT_LIST_COPY.invalid(maxLength) };
      }
      return { text: trimmed };
    },
  };
  const add = useCallback(
    (text: string): Promise<boolean> => {
      if (rowsRef.current.length >= maxItems) {
        return Promise.resolve(false);
      }
      const id = `${listId}-draft-${rowCounterRef.current}`;
      rowCounterRef.current += 1;
      commit([{ id, text }, ...rowsRef.current]);
      return Promise.resolve(true);
    },
    [commit, maxItems, listId],
  );
  const edit = useCallback(
    (id: string, text: string): Promise<boolean> => {
      commit(
        rowsRef.current.map((row) => {
          if (row.id === id) {
            return { ...row, text };
          }
          return row;
        }),
      );
      return Promise.resolve(true);
    },
    [commit],
  );
  const remove = useCallback(
    (id: string): void => {
      if (rowsRef.current.length > 1) {
        commit(rowsRef.current.filter((row) => row.id !== id));
        queueMicrotask(() => legendRef.current?.focus());
      }
    },
    [commit],
  );
  const move = useCallback(
    (id: string, before: string | undefined): Promise<boolean> => {
      const latest = rowsRef.current;
      const moved = latest.find((row) => row.id === id);
      if (moved === undefined || id === before) {
        return Promise.resolve(false);
      }
      const rest = latest.filter((row) => row.id !== id);
      const index = rest.findIndex((row) => row.id === before);
      if (index < 0) {
        commit([...rest, moved]);
      } else {
        commit([...rest.slice(0, index), moved, ...rest.slice(index)]);
      }
      return Promise.resolve(true);
    },
    [commit],
  );
  return (
    <fieldset className="flex min-w-0 flex-col gap-3">
      <legend ref={legendRef} tabIndex={-1} className="font-medium text-sm">
        {label}
      </legend>
      <FieldHint>{hint}</FieldHint>
      <input ref={inputRef} type="hidden" name={name} value={value} />
      {error !== undefined && <Alert>{error}</Alert>}
      <EditableListScope>
        <AddListItem
          label={TEXT_LIST_COPY.add}
          editor={editor}
          disabled={rows.length >= maxItems}
          onSave={add}
        />
        <EditableList label={label} onMove={move}>
          {rows.map((row, index) => (
            <TextRowEditor
              key={row.id}
              row={row}
              marker={marker}
              place={index + 1}
              editor={editor}
              removeAllowed={rows.length > 1}
              edit={edit}
              remove={remove}
            />
          ))}
        </EditableList>
      </EditableListScope>
    </fieldset>
  );
}

export { TextListField };
