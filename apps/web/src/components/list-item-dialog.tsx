"use client";

import { Dialog } from "radix-ui";
import {
  type ChangeEvent,
  type JSX,
  type RefObject,
  type SubmitEvent,
  useCallback,
  useRef,
  useState,
} from "react";
import { reportAsyncEventFailure } from "@/components/async-event.ts";
import { CadenceMenu } from "@/components/cadence-menu.tsx";
import { FormDialog } from "@/components/form-dialog.tsx";
import { editorFor, type ListChanges } from "@/components/list-changes.ts";
import { Button } from "@/components/ui/button.tsx";
import { TextAreaField, TextField } from "@/components/ui/field.tsx";
import { Alert, FormStatus } from "@/components/ui/form-message.tsx";
import { sameText } from "@/lists/list.ts";
import type { ListItemChange } from "@/lists/list-item.ts";
import type { ListItem } from "@/lists/list-item-store.ts";
import type { List } from "@/lists/list-store.ts";
import type { Cadence } from "@/streaks/streaks.ts";
import { EDITABLE_LIST_COPY } from "@/ui/copy/editable-list.ts";
import { LISTS_COPY } from "@/ui/copy/lists.ts";
import { QUEST_OVERVIEW_COPY } from "@/ui/copy/quest-overview.ts";

const ADD_COPY: typeof QUEST_OVERVIEW_COPY.adder = QUEST_OVERVIEW_COPY.adder;

type ListItemDialogChoice =
  | { readonly kind: "add" }
  | {
      readonly kind: "edit";
      readonly item: ListItem;
      readonly opener: HTMLElement;
    };

// A pinned scroll's Add or Edit dialog. A refusal keeps the draft here.
// A successful mutation leaves its feedback and Undo with the scroll.
function ListItemDialog({
  choice,
  list,
  contents,
  run,
  addButton,
  onClose,
}: {
  readonly choice: ListItemDialogChoice;
  readonly list: List;
  readonly contents: readonly ListItem[];
  readonly run: ListChanges["runOn"];
  readonly addButton: RefObject<HTMLButtonElement | null>;
  readonly onClose: () => void;
}): JSX.Element {
  const { id, type, name } = list;
  const editor = editorFor(type);
  let title = QUEST_OVERVIEW_COPY.addTo(type, name);
  let initial = "";
  let label: string = ADD_COPY.text(type);
  let placeholder: string | undefined = editor.placeholder;
  let submitLabel = ADD_COPY.add;
  let pendingLabel = ADD_COPY.adding;
  if (choice.kind === "edit") {
    ({ label, save: submitLabel } = editor);
    title = label;
    initial = choice.item.text;
    placeholder = undefined;
    pendingLabel = EDITABLE_LIST_COPY.saving;
  }

  const [open, setOpen] = useState(true);
  const [text, setText] = useState(initial);
  const [cadence, setCadence] = useState<Cadence | undefined>();
  const [invalid, setInvalid] = useState<string>();
  const [problem, setProblem] = useState<string | undefined>();
  const [saving, setSaving] = useState(false);
  const savingRef = useRef<boolean>(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const write = useCallback(
    (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>): void => {
      setText(event.currentTarget.value);
      setInvalid(undefined);
      setProblem(undefined);
    },
    [],
  );
  const save = useCallback(
    async (event: SubmitEvent<HTMLFormElement>): Promise<void> => {
      event.preventDefault();
      if (savingRef.current) {
        return;
      }
      const checked = editor.validate(text);
      if ("problem" in checked) {
        setInvalid(checked.problem);
        (inputRef.current ?? textareaRef.current)?.focus();
        return;
      }
      let change: ListItemChange = { kind: "add", text: checked.text };
      if (choice.kind === "edit") {
        if (checked.text === choice.item.text) {
          setOpen(false);
          return;
        }
        change = { kind: "edit", id: choice.item.id, text: checked.text };
      } else {
        const same = contents.find((item) => sameText(item, checked.text));
        if (same !== undefined) {
          setInvalid(ADD_COPY.already(same.text, same.checkedOff));
          inputRef.current?.focus();
          return;
        }
        if (cadence !== undefined) {
          change = { ...change, cadence };
        }
      }

      savingRef.current = true;
      setSaving(true);
      setProblem(undefined);
      const saved = await run({ id, type }, change, {
        formProblem: setProblem,
      }).finally(() => {
        savingRef.current = false;
        setSaving(false);
      });
      if (saved) {
        setOpen(false);
      } else {
        (inputRef.current ?? textareaRef.current)?.focus();
      }
    },
    [cadence, choice, contents, editor, id, run, text, type],
  );
  const submit = useCallback(
    (event: SubmitEvent<HTMLFormElement>): void => {
      reportAsyncEventFailure(save(event));
    },
    [save],
  );
  const changeOpen = useCallback((next: boolean): void => {
    if (!savingRef.current) {
      setOpen(next);
    }
  }, []);
  const opened = useCallback(
    (event: Event): void => {
      const field = inputRef.current ?? textareaRef.current;
      if (field !== null) {
        event.preventDefault();
        field.focus();
        if (choice.kind === "edit") {
          field.select();
        }
      }
    },
    [choice.kind],
  );
  const closed = useCallback(
    (event: Event): void => {
      event.preventDefault();
      if (choice.kind === "edit" && choice.opener.isConnected) {
        choice.opener.focus();
      }
      if (choice.kind === "add" || document.activeElement !== choice.opener) {
        addButton.current?.focus();
      }
      onClose();
    },
    [addButton, choice, onClose],
  );

  const field = {
    autoComplete: "off",
    label,
    name: "text",
    placeholder,
    value: text,
    onChange: write,
    error: invalid,
    maxLength: editor.maxLength,
    readOnly: saving,
  };
  let input = <TextField {...field} ref={inputRef} />;
  if (choice.kind === "edit" && editor.multiline === true) {
    input = <TextAreaField {...field} ref={textareaRef} rows={4} />;
  }
  return (
    <FormDialog
      title={title}
      closeLabel={LISTS_COPY.close}
      closeDisabled={saving}
      trigger={null}
      open={open}
      onOpenChange={changeOpen}
      onOpenAutoFocus={opened}
      onCloseAutoFocus={closed}
    >
      <form className="list-item-form" noValidate={true} onSubmit={submit}>
        {input}
        {choice.kind === "add" && type === "task" && (
          <CadenceMenu
            cadence={cadence}
            onChange={setCadence}
            inputRef={inputRef}
            disabled={saving}
            portal={true}
            startAligned={true}
          />
        )}
        {problem !== undefined && <Alert>{problem}</Alert>}
        <FormStatus icon="more">{saving === true && pendingLabel}</FormStatus>
        <div className="list-item-form-actions">
          <Dialog.Close asChild={true}>
            <Button disabled={saving} variant="secondary">
              {LISTS_COPY.cancel}
            </Button>
          </Dialog.Close>
          <Button aria-busy={saving} disabled={saving} type="submit">
            {submitLabel}
          </Button>
        </div>
      </form>
    </FormDialog>
  );
}

export { ListItemDialog };
