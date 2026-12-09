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
import { FormDialog } from "@/components/form-dialog.tsx";
import { Button } from "@/components/ui/button.tsx";
import type { EditorOptions } from "@/components/ui/editable-list-contract.ts";
import { TextAreaField, TextField } from "@/components/ui/field.tsx";
import { Alert } from "@/components/ui/form-message.tsx";
import { EDITABLE_LIST_COPY } from "@/ui/copy/editable-list.ts";
import { LISTS_COPY } from "@/ui/copy/lists.ts";

interface EditDialogProps {
  readonly initial: string;
  readonly title: string;
  readonly editor: EditorOptions;
  readonly problem: string | undefined;
  readonly onSave: (text: string) => Promise<boolean>;
  readonly onClose: () => void;
  readonly opener: HTMLElement;
}

function ListEditDialog({
  initial,
  title,
  editor,
  problem,
  onSave,
  onClose,
  opener,
}: EditDialogProps): JSX.Element {
  const [open, setOpen] = useState(true);
  const [text, setText] = useState(initial);
  const [invalid, setInvalid] = useState<string>();
  const [failed, setFailed] = useState<boolean>(false);
  const [saving, setSaving] = useState<boolean>(false);
  const savingRef = useRef<boolean>(false);
  const change = useCallback(
    (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>): void => {
      setText(event.currentTarget.value);
      setInvalid(undefined);
      setFailed(false);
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
        event.currentTarget
          .querySelector<HTMLElement>('[name="text"]')
          ?.focus();
        return;
      }
      if (checked.text === initial) {
        setOpen(false);
        return;
      }
      savingRef.current = true;
      setSaving(true);
      setFailed(false);
      const saved = await onSave(checked.text).finally(() => {
        savingRef.current = false;
        setSaving(false);
      });
      if (saved) {
        setOpen(false);
      } else {
        setFailed(true);
      }
    },
    [editor, initial, onSave, text],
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
  const opened = useCallback((event: Event): void => {
    if (event.target instanceof HTMLElement) {
      const field = event.target.querySelector<
        HTMLInputElement | HTMLTextAreaElement
      >('[name="text"]');
      if (field !== null) {
        event.preventDefault();
        field.focus();
        field.select();
      }
    }
  }, []);
  const closed = useCallback(
    (event: Event): void => {
      event.preventDefault();
      opener.focus();
      onClose();
    },
    [onClose, opener],
  );

  const field = {
    label: editor.label,
    name: "text",
    value: text,
    onChange: change,
    error: invalid,
    maxLength: editor.maxLength,
    readOnly: saving,
  };
  let input = <TextField {...field} />;
  if (editor.multiline === true) {
    input = <TextAreaField {...field} rows={4} />;
  }
  return (
    <FormDialog
      title={title}
      closeLabel={LISTS_COPY.close}
      trigger={null}
      open={open}
      onOpenChange={changeOpen}
      onOpenAutoFocus={opened}
      onCloseAutoFocus={closed}
    >
      <form className="list-item-form" onSubmit={submit}>
        {input}
        {failed === true && (
          <Alert>{problem ?? EDITABLE_LIST_COPY.saveFailed}</Alert>
        )}
        <div className="list-item-form-actions">
          <Dialog.Close asChild={true}>
            <Button disabled={saving} variant="secondary">
              {editor.cancel}
            </Button>
          </Dialog.Close>
          <Button aria-busy={saving} disabled={saving} type="submit">
            {editor.save}
          </Button>
        </div>
      </form>
    </FormDialog>
  );
}

export { ListEditDialog };
