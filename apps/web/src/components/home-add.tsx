"use client";

import {
  type FocusEvent,
  type JSX,
  type KeyboardEvent,
  type SubmitEvent,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { reportAsyncEventFailure } from "@/components/async-event.ts";
import { Button } from "@/components/ui/button.tsx";
import type { EditorOptions } from "@/components/ui/editable-list-contract.ts";
import { SelectControl } from "@/components/ui/field.tsx";
import { Alert } from "@/components/ui/form-message.tsx";
import { Icon } from "@/components/ui/icon.tsx";
import { useEntry } from "@/components/use-entry.ts";
import type { ListId } from "@/lists/list.ts";
import { HOME_COPY } from "@/ui/copy/home.ts";

// A list Home can add to, named in the menu as "QUEST_NAME › LIST_NAME".
interface HomeAddChoice {
  readonly id: ListId;
  readonly questName: string;
  readonly name: string;
}

// What a Home add row says: its button, its field's name and the hint
// under it.
interface HomeAddWords {
  readonly button: string;
  readonly field: string;
  readonly hint: string;
}

function AddEntry<Choice extends HomeAddChoice>({
  words,
  validate,
  choices,
  defaultList,
  busy,
  onAdd,
  close,
}: {
  readonly words: HomeAddWords;
  readonly validate: EditorOptions["validate"];
  readonly choices: readonly Choice[];
  readonly defaultList: ListId | undefined;
  readonly busy: boolean;
  readonly onAdd: (list: Choice, text: string) => Promise<boolean>;
  readonly close: (returnFocus: boolean) => void;
}): JSX.Element {
  const [picked, setPicked] = useState(defaultList);
  const list = choices.find(({ id }) => id === picked) ?? choices[0];
  const add = useCallback(
    (entry: string): Promise<boolean> => {
      if (list === undefined || busy) {
        return Promise.resolve(false);
      }
      return onAdd(list, entry);
    },
    [busy, list, onAdd],
  );
  const { text, problem, inputRef, change, submit } = useEntry(validate, add);
  const hintId = useId();
  const errorId = useId();
  useLayoutEffect(() => {
    inputRef.current?.focus();
  }, [inputRef]);
  const choose = useCallback(
    (value: string): void => {
      const choice = choices.find(({ id }) => id === value);
      setPicked(choice?.id);
    },
    [choices],
  );
  const submitEntry = useCallback(
    (event: SubmitEvent<HTMLFormElement>): void => {
      reportAsyncEventFailure(submit(event));
    },
    [submit],
  );
  const onEscape = useCallback(
    (event: KeyboardEvent<HTMLElement>): void => {
      if (
        event.key === "Escape" &&
        !event.defaultPrevented &&
        event.currentTarget.getAttribute("aria-expanded") !== "true" &&
        !busy
      ) {
        event.preventDefault();
        close(true);
      }
    },
    [busy, close],
  );
  const formRef = useRef<HTMLFormElement>(null);
  const outsidePressRef = useRef(false);
  const empty = text === "" && !busy;
  useEffect(() => {
    if (!empty) {
      return;
    }
    function outside(target: EventTarget | null): boolean {
      return (
        target instanceof Node && formRef.current?.contains(target) !== true
      );
    }
    // A press outside can blur the field before it clicks. Leave the row
    // in place until click has a target, so a control below it can be used.
    function press(event: PointerEvent): void {
      outsidePressRef.current = outside(event.target);
    }
    function click(event: MouseEvent): void {
      outsidePressRef.current = false;
      if (outside(event.target)) {
        close(false);
      }
    }
    function cancel(): void {
      outsidePressRef.current = false;
      if (outside(document.activeElement)) {
        close(false);
      }
    }
    document.addEventListener("pointerdown", press, true);
    document.addEventListener("click", click, true);
    document.addEventListener("pointercancel", cancel, true);
    return (): void => {
      document.removeEventListener("pointerdown", press, true);
      document.removeEventListener("click", click, true);
      document.removeEventListener("pointercancel", cancel, true);
      outsidePressRef.current = false;
    };
  }, [close, empty]);
  const onLeave = useCallback(
    (event: FocusEvent<HTMLInputElement | HTMLButtonElement>): void => {
      if (
        empty &&
        !outsidePressRef.current &&
        event.currentTarget.form?.contains(event.relatedTarget) !== true
      ) {
        close(false);
      }
    },
    [close, empty],
  );
  let describedBy = hintId;
  if (problem !== undefined) {
    describedBy = `${hintId} ${errorId}`;
  }
  return (
    <form className="home-add" onSubmit={submitEntry} ref={formRef}>
      <input
        aria-describedby={describedBy}
        aria-invalid={problem !== undefined}
        aria-label={words.field}
        className="input-field home-add-text"
        onBlur={onLeave}
        onChange={change}
        onKeyDown={onEscape}
        readOnly={busy}
        ref={inputRef}
        value={text}
      />
      <SelectControl
        aria-label={HOME_COPY.listField}
        className="input-field home-add-list"
        disabled={busy}
        onBlur={onLeave}
        onValueChange={choose}
        onKeyDown={onEscape}
        value={list?.id}
        options={choices.map(({ id, questName, name }) => ({
          value: id,
          label: HOME_COPY.listName(questName, name),
        }))}
      />
      <Button
        disabled={busy}
        onBlur={onLeave}
        onKeyDown={onEscape}
        type="submit"
      >
        {HOME_COPY.add}
      </Button>
      <p className="home-add-hint text-muted text-sm" id={hintId}>
        {words.hint}
      </p>
      {problem !== undefined && <Alert id={errorId}>{problem}</Alert>}
    </form>
  );
}

// A Home card's add button, which opens a row of a field, a menu of the
// lists it can add to, starting on defaultList, and Add. Add or Enter
// passes validated text to onAdd; once onAdd resolves true the field
// empties, and either way it keeps focus with the list still chosen. Esc
// closes the row, as does leaving it empty. Without choices there is no
// button.
function HomeAdd<Choice extends HomeAddChoice>({
  words,
  validate,
  choices,
  defaultList,
  busy,
  onAdd,
}: {
  readonly words: HomeAddWords;
  readonly validate: EditorOptions["validate"];
  readonly choices: readonly Choice[];
  readonly defaultList: ListId | undefined;
  readonly busy: boolean;
  readonly onAdd: (list: Choice, text: string) => Promise<boolean>;
}): JSX.Element | null {
  const [open, setOpen] = useState<boolean>(false);
  const returnFocusRef = useRef(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const show = useCallback((): void => {
    setOpen(true);
  }, []);
  const close = useCallback((focus: boolean): void => {
    returnFocusRef.current = focus;
    setOpen(false);
  }, []);
  useLayoutEffect(() => {
    if (!open && returnFocusRef.current) {
      returnFocusRef.current = false;
      buttonRef.current?.focus();
    }
  }, [open]);
  if (choices.length === 0) {
    return null;
  }
  if (open) {
    return (
      <AddEntry
        words={words}
        validate={validate}
        choices={choices}
        defaultList={defaultList}
        busy={busy}
        onAdd={onAdd}
        close={close}
      />
    );
  }
  return (
    <Button
      className="self-start"
      onClick={show}
      ref={buttonRef}
      variant="quiet"
    >
      <Icon name="plus" />
      {words.button}
    </Button>
  );
}

export { HomeAdd };
