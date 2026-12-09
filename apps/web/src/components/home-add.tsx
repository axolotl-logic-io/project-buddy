"use client";

import { Dialog } from "radix-ui";
import {
  type JSX,
  type ReactNode,
  type RefObject,
  type SubmitEvent,
  useCallback,
  useRef,
  useState,
} from "react";
import { reportAsyncEventFailure } from "@/components/async-event.ts";
import { CadenceMenu } from "@/components/cadence-menu.tsx";
import { FormDialog } from "@/components/form-dialog.tsx";
import { Button } from "@/components/ui/button.tsx";
import type { EditorOptions } from "@/components/ui/editable-list-contract.ts";
import { SelectControl, TextField } from "@/components/ui/field.tsx";
import { Alert } from "@/components/ui/form-message.tsx";
import { Icon } from "@/components/ui/icon.tsx";
import { useEntry } from "@/components/use-entry.ts";
import type { ListId } from "@/lists/list.ts";
import type { Cadence } from "@/streaks/streaks.ts";
import { HOME_COPY } from "@/ui/copy/home.ts";

interface HomeAddChoice {
  readonly id: ListId;
  readonly questName: string;
  readonly name: string;
}

interface HomeAddProps<Choice extends HomeAddChoice> {
  readonly words: {
    readonly button: string;
    readonly field: string;
    readonly hint?: string;
  };
  readonly validate: EditorOptions["validate"];
  readonly choices: readonly Choice[];
  readonly defaultList: ListId | undefined;
  readonly defaultCadence?: Cadence;
  readonly busy: boolean;
  readonly problem?: string | undefined;
  readonly onAdd: (
    list: Choice,
    text: string,
    cadence: Cadence | undefined,
  ) => Promise<boolean>;
  readonly children?: ReactNode;
}

function AddEntry<Choice extends HomeAddChoice>({
  words,
  validate,
  choices,
  defaultList,
  defaultCadence,
  busy,
  problem,
  onAdd,
  close,
  savingRef,
}: HomeAddProps<Choice> & {
  readonly close: () => void;
  readonly savingRef: RefObject<boolean>;
}): JSX.Element {
  const [picked, setPicked] = useState(defaultList);
  const [cadence, setCadence] = useState(defaultCadence);
  const [saving, setSaving] = useState<boolean>(false);
  const [failed, setFailed] = useState<boolean>(false);
  const list = choices.find(({ id }) => id === picked) ?? choices[0];
  async function add(entry: string): Promise<boolean> {
    if (list === undefined || busy || savingRef.current) {
      return false;
    }
    savingRef.current = true;
    setSaving(true);
    setFailed(false);
    try {
      const saved = await onAdd(list, entry, cadence);
      setFailed(!saved);
      if (saved) {
        close();
      }
      return saved;
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }
  const {
    text,
    problem: invalid,
    inputRef,
    change,
    submit,
  } = useEntry(validate, add);
  const choose = useCallback(
    (value: string): void => {
      setPicked(choices.find(({ id }) => id === value)?.id);
    },
    [choices],
  );
  const submitEntry = useCallback(
    (event: SubmitEvent<HTMLFormElement>): void => {
      reportAsyncEventFailure(submit(event));
    },
    [submit],
  );
  const blocked = busy || saving;
  return (
    <form className="list-item-form" onSubmit={submitEntry}>
      <TextField
        autoComplete="off"
        label={words.field}
        name="text"
        hint={words.hint}
        error={invalid}
        onChange={change}
        readOnly={blocked}
        ref={inputRef}
        value={text}
      />
      <SelectControl
        aria-label={HOME_COPY.listField}
        className="input-field"
        disabled={blocked}
        onValueChange={choose}
        value={list?.id}
        options={choices.map(({ id, questName, name }) => ({
          value: id,
          label: HOME_COPY.listName(questName, name),
        }))}
      />
      {defaultCadence !== undefined && (
        <CadenceMenu
          cadence={cadence}
          onChange={setCadence}
          inputRef={inputRef}
          disabled={blocked}
          portal={true}
          startAligned={true}
        />
      )}
      {failed === true && problem !== undefined && <Alert>{problem}</Alert>}
      <div className="list-item-form-actions">
        <Dialog.Close asChild={true}>
          <Button disabled={saving} variant="secondary">
            {HOME_COPY.cancel}
          </Button>
        </Dialog.Close>
        <Button aria-busy={blocked} disabled={blocked} type="submit">
          {HOME_COPY.add}
        </Button>
      </div>
    </form>
  );
}

function focusHomeText(event: Event): void {
  if (event.target instanceof HTMLElement) {
    const field = event.target.querySelector<HTMLInputElement>("input");
    if (field !== null) {
      event.preventDefault();
      field.focus();
    }
  }
}

function HomeAdd<Choice extends HomeAddChoice>(
  props: HomeAddProps<Choice>,
): JSX.Element | null {
  const [open, setOpen] = useState<boolean>(false);
  const savingRef = useRef<boolean>(false);
  const changeOpen = useCallback((next: boolean): void => {
    if (!savingRef.current) {
      setOpen(next);
    }
  }, []);
  const close = useCallback((): void => {
    setOpen(false);
  }, []);
  if (props.choices.length === 0) {
    return null;
  }
  return (
    <FormDialog
      title={props.words.button}
      closeLabel={HOME_COPY.close}
      open={open}
      onOpenChange={changeOpen}
      onOpenAutoFocus={focusHomeText}
      trigger={
        <Button className="self-start" variant="quiet">
          <Icon name="plus" />
          {props.words.button}
        </Button>
      }
    >
      <AddEntry {...props} close={close} savingRef={savingRef} />
      {props.children}
    </FormDialog>
  );
}

export { HomeAdd };
