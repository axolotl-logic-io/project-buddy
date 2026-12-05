"use client";

import {
  type ChangeEvent,
  type FocusEvent,
  type JSX,
  type KeyboardEvent,
  type SubmitEvent,
  useCallback,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { reportAsyncEventFailure } from "@/components/async-event.ts";
import { editorFor } from "@/components/list-changes.ts";
import { Button } from "@/components/ui/button.tsx";
import { Alert } from "@/components/ui/form-message.tsx";
import { Icon } from "@/components/ui/icon.tsx";
import { useEntry } from "@/components/use-entry.ts";
import type { ListId } from "@/lists/list.ts";
import type { StreakTaskList } from "@/streaks/streak-add-store.ts";
import type { Cadence } from "@/streaks/streaks.ts";
import { HOME_COPY } from "@/ui/copy/home.ts";

const TASK_EDITOR = editorFor("task");
type AddTask = (
  cadence: Cadence,
  list: StreakTaskList,
  text: string,
) => Promise<boolean>;

function TaskEntry({
  cadence,
  choices,
  defaultList,
  busy,
  onAdd,
  close,
}: {
  readonly cadence: Cadence;
  readonly choices: readonly StreakTaskList[];
  readonly defaultList: ListId | undefined;
  readonly busy: boolean;
  readonly onAdd: AddTask;
  readonly close: (returnFocus: boolean) => void;
}): JSX.Element {
  const [picked, pick] = useState(defaultList);
  const list = choices.find(({ id }) => id === picked) ?? choices[0];
  const add = useCallback(
    (entry: string): Promise<boolean> => {
      if (list === undefined || busy) {
        return Promise.resolve(false);
      }
      return onAdd(cadence, list, entry);
    },
    [busy, cadence, list, onAdd],
  );
  const { text, problem, inputRef, change, submit } = useEntry(
    TASK_EDITOR.validate,
    add,
  );
  const hintId = useId();
  const errorId = useId();
  useLayoutEffect(() => {
    inputRef.current?.focus();
  }, [inputRef]);
  const choose = useCallback(
    (event: ChangeEvent<HTMLSelectElement>): void => {
      const choice = choices.find(({ id }) => id === event.currentTarget.value);
      pick(choice?.id);
    },
    [choices],
  );
  const submitTask = useCallback(
    (event: SubmitEvent<HTMLFormElement>): void => {
      reportAsyncEventFailure(submit(event));
    },
    [submit],
  );
  const onEscape = useCallback(
    (event: KeyboardEvent<HTMLElement>): void => {
      if (event.key === "Escape" && !event.defaultPrevented && !busy) {
        event.preventDefault();
        close(true);
      }
    },
    [busy, close],
  );
  const onLeave = useCallback(
    (
      event: FocusEvent<
        HTMLInputElement | HTMLSelectElement | HTMLButtonElement
      >,
    ): void => {
      if (
        text === "" &&
        !busy &&
        event.currentTarget.form?.contains(event.relatedTarget) !== true
      ) {
        close(false);
      }
    },
    [busy, close, text],
  );
  let describedBy = hintId;
  if (problem !== undefined) {
    describedBy = `${hintId} ${errorId}`;
  }
  return (
    <form className="streak-add" onSubmit={submitTask}>
      <input
        aria-describedby={describedBy}
        aria-invalid={problem !== undefined}
        aria-label={HOME_COPY.taskField}
        className="input-field streak-add-text"
        onBlur={onLeave}
        onChange={change}
        onKeyDown={onEscape}
        readOnly={busy}
        ref={inputRef}
        value={text}
      />
      <select
        aria-label={HOME_COPY.listField}
        className="input-field streak-add-list"
        disabled={busy}
        onBlur={onLeave}
        onChange={choose}
        onKeyDown={onEscape}
        value={list?.id}
      >
        {choices.map(({ id, questName, name }) => (
          <option key={id} value={id}>
            {HOME_COPY.taskListName(questName, name)}
          </option>
        ))}
      </select>
      <Button
        disabled={busy}
        onBlur={onLeave}
        onKeyDown={onEscape}
        type="submit"
      >
        {HOME_COPY.add}
      </Button>
      <p className="streak-add-hint text-muted text-sm" id={hintId}>
        {HOME_COPY.addHint(cadence)}
      </p>
      {problem !== undefined && <Alert id={errorId}>{problem}</Alert>}
    </form>
  );
}

// The add button and its field, list menu and Add, for one cadence.
function StreakTaskAdd({
  cadence,
  choices,
  defaultList,
  busy,
  onAdd,
}: {
  readonly cadence: Cadence;
  readonly choices: readonly StreakTaskList[];
  readonly defaultList: ListId | undefined;
  readonly busy: boolean;
  readonly onAdd: AddTask;
}): JSX.Element | null {
  const [open, setOpen] = useState<boolean>(false);
  const returnFocusRef = useRef(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const show = useCallback((): void => setOpen(true), []);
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
      <TaskEntry
        cadence={cadence}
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
      {HOME_COPY.addTask(cadence)}
    </Button>
  );
}

export { StreakTaskAdd };
