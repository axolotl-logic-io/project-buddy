"use client";

import { Dialog } from "radix-ui";
import {
  type ChangeEvent,
  type JSX,
  type SubmitEvent,
  useCallback,
  useRef,
  useState,
} from "react";
import { reportAsyncEventFailure } from "@/components/async-event.ts";
import { CadenceMenu } from "@/components/cadence-menu.tsx";
import { FormDialog } from "@/components/form-dialog.tsx";
import { editorFor } from "@/components/list-changes.ts";
import { Button } from "@/components/ui/button.tsx";
import { TextField } from "@/components/ui/field.tsx";
import { Alert, FormStatus } from "@/components/ui/form-message.tsx";
import { sameText } from "@/lists/list.ts";
import type { ListItem } from "@/lists/list-item-store.ts";
import type { List } from "@/lists/list-store.ts";
import type { Cadence } from "@/streaks/streaks.ts";
import { QUEST_OVERVIEW_COPY } from "@/ui/copy/quest-overview.ts";

const COPY: typeof QUEST_OVERVIEW_COPY.adder = QUEST_OVERVIEW_COPY.adder;

// The field, the dialog's first input, takes focus when the dialog opens.
function focusField(event: Event): void {
  const { target } = event;
  if (!(target instanceof HTMLElement)) {
    return;
  }
  const field = target.querySelector<HTMLInputElement>("input");
  if (field !== null) {
    event.preventDefault();
    field.focus();
  }
}

// The form in the dialog: the list item's field, for a task list the menu
// of whether the task repeats, then Cancel and Add. A text the list's
// editor refuses, or one a list item has already, stays, with the reason
// under the field; a failed save stays, with the reason under the form.
function ListAddForm({
  list,
  contents,
  problem,
  onAdd,
}: {
  readonly list: List;
  readonly contents: readonly ListItem[];
  readonly problem: string | undefined;
  readonly onAdd: (
    text: string,
    cadence: Cadence | undefined,
  ) => Promise<boolean>;
}): JSX.Element {
  const editor = editorFor(list.type);
  const inputRef = useRef<HTMLInputElement>(null);
  const [text, setText] = useState<string>("");
  const [cadence, setCadence] = useState<Cadence>();
  const [badText, setBadText] = useState<string | undefined>();
  const [saving, setSaving] = useState<boolean>(false);
  const [failed, setFailed] = useState<boolean>(false);
  const write = useCallback((event: ChangeEvent<HTMLInputElement>): void => {
    setText(event.currentTarget.value);
    setBadText(undefined);
    setFailed(false);
  }, []);
  const save = useCallback(
    async (event: SubmitEvent<HTMLFormElement>): Promise<void> => {
      event.preventDefault();
      if (saving) {
        return;
      }
      const checked = editor.validate(text);
      if ("problem" in checked) {
        setBadText(checked.problem);
        inputRef.current?.focus();
        return;
      }
      const same = contents.find((item) => sameText(item, checked.text));
      if (same !== undefined) {
        setBadText(COPY.already(same.text, same.checkedOff));
        inputRef.current?.focus();
        return;
      }
      setSaving(true);
      setFailed(false);
      const done = await onAdd(checked.text, cadence);
      setSaving(false);
      setFailed(!done);
    },
    [cadence, contents, editor, onAdd, saving, text],
  );
  const submitSave = useCallback(
    (event: SubmitEvent<HTMLFormElement>): void => {
      reportAsyncEventFailure(save(event));
    },
    [save],
  );
  let status = "";
  if (saving) {
    status = COPY.adding;
  }
  return (
    <form className="list-item-form" noValidate={true} onSubmit={submitSave}>
      <TextField
        ref={inputRef}
        autoComplete="off"
        label={COPY.text(list.type)}
        name="text"
        placeholder={editor.placeholder}
        value={text}
        onChange={write}
        error={badText}
        maxLength={editor.maxLength}
      />
      {list.type === "task" && (
        <CadenceMenu
          cadence={cadence}
          onChange={setCadence}
          inputRef={inputRef}
          disabled={saving}
          portal={true}
          startAligned={true}
        />
      )}
      {failed && problem !== undefined && <Alert>{problem}</Alert>}
      <FormStatus icon="more">{status}</FormStatus>
      <div className="list-item-form-actions">
        <Dialog.Close asChild={true}>
          <Button variant="secondary">{COPY.cancel}</Button>
        </Dialog.Close>
        <Button aria-busy={saving} disabled={saving} type="submit">
          {COPY.add}
        </Button>
      </div>
    </form>
  );
}

// The modal dialog that a pinned list's Add opens, which adds one list
// item to the list, as the Add a date dialog adds a date: it opens on an
// empty field, in focus, and closes on Escape, Cancel, its close button or a
// click beside it, adding nothing. onAdd adds a text the list's editor
// takes and no list item has, and resolves true once it is saved, when
// the caller closes the dialog; problem is why a save failed. onClosed
// places focus once the dialog has closed.
function ListAddDialog({
  list,
  contents,
  open,
  onOpenChange,
  problem,
  onAdd,
  onClosed,
}: {
  readonly list: List;
  // The list's items, which a new one mustn't repeat.
  readonly contents: readonly ListItem[];
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly problem: string | undefined;
  readonly onAdd: (
    text: string,
    cadence: Cadence | undefined,
  ) => Promise<boolean>;
  readonly onClosed: (event: Event) => void;
}): JSX.Element {
  return (
    <FormDialog
      title={QUEST_OVERVIEW_COPY.addTo(list.type, list.name)}
      closeLabel={COPY.close}
      open={open}
      onOpenChange={onOpenChange}
      trigger={null}
      onOpenAutoFocus={focusField}
      onCloseAutoFocus={onClosed}
    >
      <ListAddForm
        list={list}
        contents={contents}
        problem={problem}
        onAdd={onAdd}
      />
    </FormDialog>
  );
}

export { ListAddDialog };
