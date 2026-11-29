"use client";

import { DropdownMenu } from "radix-ui";
import {
  type ChangeEvent,
  createContext,
  type JSX,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useEffectEvent,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { Button } from "@/components/ui/button.tsx";
import type {
  EditorOptions,
  SplitOptions,
} from "@/components/ui/editable-list-contract.ts";
import { Alert } from "@/components/ui/form-message.tsx";
import { Icon } from "@/components/ui/icon.tsx";
import { SplitDialog } from "@/components/ui/split-dialog.tsx";
import { TaskCheck } from "@/components/ui/task-check.tsx";
import { EDITABLE_LIST_COPY } from "@/ui/copy/editable-list.ts";

interface SaveJob {
  readonly save: () => Promise<boolean>;
  readonly finish: (saved: boolean) => void;
  readonly fail: (error: unknown) => void;
}

interface SaveQueue {
  readonly enqueue: (save: SaveJob["save"]) => Promise<boolean>;
  readonly setBlocked: (blocked: boolean) => void;
  readonly cancelWaiting: () => void;
}

function createSaveQueue(): SaveQueue {
  const waiting: SaveJob[] = [];
  let blocked = false;
  let running = false;

  function drain(): void {
    if (running || blocked) {
      return;
    }
    const next = waiting.shift();
    if (next === undefined) {
      return;
    }
    running = true;
    Promise.resolve()
      .then(next.save)
      .then(next.finish, next.fail)
      .finally(() => {
        running = false;
        drain();
      });
  }

  return {
    enqueue(save: SaveJob["save"]): Promise<boolean> {
      return new Promise<boolean>((finish, fail) => {
        waiting.push({ save, finish, fail });
        drain();
      });
    },
    setBlocked(value: boolean): void {
      blocked = value;
      drain();
    },
    cancelWaiting(): void {
      for (const job of waiting.splice(0)) {
        job.finish(false);
      }
    },
  };
}

const SaveQueueContext = createContext<SaveQueue | undefined>(undefined);

// Add and row editors in the same list share one ordered stream of saves.
// Other list actions can temporarily block that stream.
function EditableListScope({
  blocked = false,
  children,
}: {
  readonly blocked?: boolean;
  readonly children: ReactNode;
}): JSX.Element {
  const [queue] = useState(createSaveQueue);
  useLayoutEffect(() => {
    queue.setBlocked(blocked);
  }, [blocked, queue]);
  useEffect(() => queue.cancelWaiting, [queue]);
  return (
    <SaveQueueContext.Provider value={queue}>
      {children}
    </SaveQueueContext.Provider>
  );
}

interface SortContext {
  readonly dragging: string | undefined;
  readonly before: string | undefined;
  readonly start: (id: string) => void;
  readonly move: (x: number, y: number) => void;
  readonly drop: () => void;
  readonly cancel: () => void;
  readonly keyboard: (id: string, direction: "up" | "down") => void;
}
const SortContext = createContext<SortContext | undefined>(undefined);

// Reordering uses pointer events for mouse, pen and touch, with the same
// before-item operation for the handle's keyboard controls. As cards, the
// rows wrap into a grid, such as a tally list's counter cards.
function EditableList({
  children,
  label,
  layout = "rows",
  onMove,
}: {
  readonly children: ReactNode;
  readonly label: string;
  readonly layout?: "rows" | "cards";
  readonly onMove?:
    | ((id: string, before: string | undefined) => Promise<boolean>)
    | undefined;
}): JSX.Element {
  const listRef = useRef<HTMLUListElement>(null);
  const [dragging, setDragging] = useState<string | undefined>();
  const [before, setBefore] = useState<string | undefined>();
  const [announcement, setAnnouncement] = useState("");
  const targetRef = useRef<string | undefined>(undefined);
  const focusAfterReorderRef = useRef<string | undefined>(undefined);
  useLayoutEffect(() => {
    const id = focusAfterReorderRef.current;
    if (id === undefined) {
      return;
    }
    const row = Array.from(listRef.current?.children ?? []).find(
      (item) => item.getAttribute("data-list-item") === id,
    );
    const handle = row?.querySelector<HTMLButtonElement>(
      "[data-reorder-handle]:enabled",
    );
    if (handle !== undefined && handle !== null) {
      focusAfterReorderRef.current = undefined;
      handle.focus();
    }
  });
  const start = useCallback((id: string): void => {
    setDragging(id);
    targetRef.current = id;
    setBefore(id);
  }, []);
  const cancel = useCallback((): void => {
    setDragging(undefined);
    setBefore(undefined);
  }, []);
  const reorder = useCallback(
    (id: string, target: string | undefined): void => {
      if (onMove === undefined || id === target) {
        return;
      }
      setAnnouncement("");
      onMove(id, target)
        .then((saved) => {
          if (saved) {
            // The handle can still be disabled until React commits the save.
            focusAfterReorderRef.current = id;
            setAnnouncement(EDITABLE_LIST_COPY.reordered);
          }
        })
        .catch(() => setAnnouncement(EDITABLE_LIST_COPY.failed));
    },
    [onMove],
  );
  const move = useCallback(
    (x: number, y: number): void => {
      const list = listRef.current;
      if (list === null) {
        return;
      }
      const bounds = list.getBoundingClientRect();
      if (x < bounds.left || x > bounds.right) {
        targetRef.current = dragging;
        setBefore(dragging);
        return;
      }
      const rows = Array.from(list.children).filter(
        (row) => row instanceof HTMLElement,
      );
      const target = rows.find((row) => {
        const box = row.getBoundingClientRect();
        return y < box.top + box.height / 2;
      });
      const { listItem } = target?.dataset ?? {};
      targetRef.current = listItem;
      setBefore(targetRef.current);
    },
    [dragging],
  );
  const drop = useCallback((): void => {
    if (dragging !== undefined) {
      reorder(dragging, targetRef.current);
    }
    cancel();
  }, [cancel, dragging, reorder]);
  const keyboard = useCallback(
    (id: string, direction: "up" | "down"): void => {
      const rows = Array.from(listRef.current?.children ?? []);
      const index = rows.findIndex((row) => {
        if (!(row instanceof HTMLElement)) {
          return false;
        }
        const { listItem } = row.dataset;
        return listItem === id;
      });
      if (index < 0) {
        return;
      }
      let target: Element | undefined;
      if (direction === "up") {
        if (index === 0) {
          return;
        }
        target = rows[index - 1];
      } else {
        if (index === rows.length - 1) {
          return;
        }
        target = rows[index + 2];
      }
      let targetId: string | undefined;
      if (target instanceof HTMLElement) {
        const { listItem } = target.dataset;
        targetId = listItem;
      }
      reorder(id, targetId);
    },
    [reorder],
  );
  let context: SortContext | undefined;
  if (onMove !== undefined) {
    context = { dragging, before, start, move, drop, cancel, keyboard };
  }
  return (
    <SortContext.Provider value={context}>
      <ul
        ref={listRef}
        aria-label={label}
        className="editable-list"
        data-layout={layout}
        data-dragging={dragging !== undefined}
        data-drop-end={dragging !== undefined && before === undefined}
      >
        {children}
      </ul>
      <span className="sr-only" aria-live="polite">
        {announcement}
      </span>
    </SortContext.Provider>
  );
}

function TextEditor({
  initial,
  editor,
  disabled,
  onSave,
  onCancel,
  onDismiss,
}: {
  readonly initial: string;
  readonly editor: EditorOptions;
  readonly disabled: boolean;
  readonly onSave: (text: string) => Promise<boolean>;
  readonly onCancel: () => void;
  readonly onDismiss: () => void;
}): JSX.Element {
  const formRef = useRef<HTMLFieldSetElement>(null);
  const inputRef = useRef<HTMLInputElement | HTMLTextAreaElement>(null);
  const savingRef = useRef<Promise<boolean> | undefined>(undefined);
  const resubmittingRef = useRef<boolean>(false);
  const clickedAwayRef = useRef<boolean>(false);
  const queue = useContext(SaveQueueContext);
  const saveRef = useRef(onSave);
  useLayoutEffect(() => {
    saveRef.current = onSave;
  }, [onSave]);
  const inputId = useId();
  const problemId = useId();
  const [text, setText] = useState(initial);
  const [problem, setProblem] = useState<string | undefined>();
  const focus = useCallback(
    (input: HTMLInputElement | HTMLTextAreaElement | null): void => {
      inputRef.current = input;
      input?.focus();
      input?.select();
    },
    [],
  );
  const change = useCallback(
    (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>): void => {
      setText(event.currentTarget.value);
      setProblem(undefined);
    },
    [],
  );
  const save = useCallback(
    (dismiss: boolean): Promise<boolean> => {
      if (savingRef.current !== undefined) {
        return savingRef.current;
      }
      if (disabled && !dismiss) {
        return Promise.resolve(false);
      }
      if (dismiss && text.trim() === initial.trim()) {
        onDismiss();
        return Promise.resolve(true);
      }
      const checked = editor.validate(text);
      if ("problem" in checked) {
        setProblem(checked.problem);
        return Promise.resolve(false);
      }
      const { text: savedText } = checked;
      async function persist(): Promise<boolean> {
        try {
          if (formRef.current === null || !(await saveRef.current(savedText))) {
            return false;
          }
          if (formRef.current === null) {
            return true;
          }
          if (dismiss || clickedAwayRef.current) {
            onDismiss();
          } else {
            onCancel();
          }
          return true;
        } catch {
          setProblem(EDITABLE_LIST_COPY.failed);
          return false;
        }
      }
      const pending =
        queue?.enqueue(persist) ?? Promise.resolve().then(persist);
      savingRef.current = pending.finally(() => {
        savingRef.current = undefined;
      });
      return savingRef.current;
    },
    [disabled, editor, initial, onCancel, onDismiss, queue, text],
  );
  const submitParent = useEffectEvent((event: SubmitEvent): void => {
    if (resubmittingRef.current) {
      return;
    }
    const parent = event.target;
    if (!(parent instanceof HTMLFormElement)) {
      return;
    }
    event.preventDefault();
    event.stopImmediatePropagation();
    const { submitter } = event;
    save(true)
      .then((saved) => {
        if (!saved) {
          return;
        }
        resubmittingRef.current = true;
        if (submitter === null) {
          parent.requestSubmit();
        } else {
          parent.requestSubmit(submitter);
        }
        resubmittingRef.current = false;
      })
      .catch(() => setProblem(EDITABLE_LIST_COPY.failed));
  });
  useEffect(() => {
    const fieldset = formRef.current;
    if (fieldset === null) {
      return;
    }
    const parent = fieldset.closest("form");
    if (parent === null) {
      return;
    }
    function submitOuter(event: SubmitEvent): void {
      submitParent(event);
    }
    parent.addEventListener("submit", submitOuter, true);
    return (): void => parent.removeEventListener("submit", submitOuter, true);
  }, []);
  const submit = useCallback(async (): Promise<void> => {
    await save(false);
  }, [save]);
  const keyDown = useCallback(
    async (
      event: KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>,
    ): Promise<void> => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        onCancel();
      } else if (event.key === "Enter" && editor.multiline !== true) {
        event.preventDefault();
        event.stopPropagation();
        await save(false);
      }
    },
    [editor.multiline, onCancel, save],
  );
  const dismissOnClick = useEffectEvent((): void => {
    clickedAwayRef.current = true;
    save(true).catch(() => setProblem(EDITABLE_LIST_COPY.failed));
  });
  useEffect(() => {
    // Let the clicked control activate before a save disables the list.
    // Only an editor present at pointer-down handles the ensuing click.
    function dismiss(): void {
      dismissOnClick();
    }
    function pointerDown(event: globalThis.PointerEvent): void {
      if (
        event.button === 0 &&
        event.target instanceof Node &&
        !formRef.current?.contains(event.target)
      ) {
        document.addEventListener("click", dismiss, { once: true });
      }
    }
    document.addEventListener("pointerdown", pointerDown, true);
    return (): void => {
      document.removeEventListener("pointerdown", pointerDown, true);
      document.removeEventListener("click", dismiss);
    };
  }, []);
  useEffect(() => {
    // A newly selected row can be disabled while the previous row saves.
    if (!(disabled || clickedAwayRef.current)) {
      inputRef.current?.focus();
    }
  }, [disabled]);
  let describedBy: string | undefined;
  if (problem !== undefined) {
    describedBy = problemId;
  }
  let Field: "input" | "textarea" = "input";
  if (editor.multiline === true) {
    Field = "textarea";
  }
  return (
    <fieldset ref={formRef} className="editable-form" aria-label={editor.label}>
      <label className="sr-only" htmlFor={inputId}>
        {editor.label}
      </label>
      <Field
        ref={focus}
        id={inputId}
        className="input-field"
        value={text}
        onChange={change}
        onKeyDown={keyDown}
        placeholder={editor.placeholder}
        aria-invalid={problem !== undefined}
        aria-describedby={describedBy}
        maxLength={editor.maxLength * 2}
        disabled={disabled}
      />
      <Button
        type="button"
        onClick={submit}
        variant="quiet"
        aria-label={editor.save}
        title={editor.save}
        disabled={disabled}
      >
        <Icon name="check" />
      </Button>
      <Button
        variant="quiet"
        onClick={onCancel}
        aria-label={editor.cancel}
        title={editor.cancel}
        disabled={disabled}
      >
        <Icon name="close" />
      </Button>
      {problem !== undefined && <Alert id={problemId}>{problem}</Alert>}
    </fieldset>
  );
}

// An item's text with the first place it holds match, ignoring case,
// marked.
function Marked({
  text,
  match,
}: {
  readonly text: string;
  readonly match: string;
}): JSX.Element {
  const at = text.toLocaleLowerCase().indexOf(match.toLocaleLowerCase());
  if (match === "" || at < 0) {
    return <span>{text}</span>;
  }
  const end = at + match.length;
  return (
    <span>
      {text.slice(0, at)}
      <mark className="editable-match">{text.slice(at, end)}</mark>
      {text.slice(end)}
    </span>
  );
}

function EditableListRow({
  id,
  text,
  editor,
  editLabel,
  actionsLabel,
  menuLabel,
  disabled,
  onSave,
  children,
  checked,
  toggleLabel,
  onToggle,
  badge,
  detail,
  leading,
  split,
  match = "",
}: {
  readonly id: string;
  readonly text: string;
  readonly editor: EditorOptions;
  readonly editLabel: string;
  readonly actionsLabel: string;
  readonly menuLabel?: string | undefined;
  readonly disabled: boolean;
  readonly onSave: (text: string) => Promise<boolean>;
  readonly children: ReactNode;
  readonly checked?: boolean | undefined;
  readonly toggleLabel?: string;
  readonly onToggle?: () => Promise<void>;
  // A short note about the item, shown before its actions, such as a
  // recurring task's repeat icon.
  readonly badge?: ReactNode;
  // Content before the text, such as a symbol or a saved date.
  readonly leading?: ReactNode;
  // More about the item, shown under its text while it isn't being edited,
  // such as a recurring task's streak chain.
  readonly detail?: ReactNode;
  // A Split action at the top of the menu, which opens a dialog that
  // replaces the item with parts.
  readonly split?: SplitOptions | undefined;
  // Text being searched for, marked where the item's text holds it.
  readonly match?: string;
}): JSX.Element {
  const sort = useContext(SortContext);
  const [editing, setEditing] = useState(false);
  const [splitting, setSplitting] = useState(false);
  const editRef = useRef<HTMLButtonElement>(null);
  const moreRef = useRef<HTMLButtonElement>(null);
  const startSplitting = useCallback((): void => setSplitting(true), []);
  // The dialog takes focus from the closing menu, and gives it back to the
  // menu's button.
  const keepFocusForSplit = useCallback(
    (event: Event): void => {
      if (splitting === true) {
        event.preventDefault();
      }
    },
    [splitting],
  );
  const returnFocus = useCallback((event: Event): void => {
    event.preventDefault();
    moreRef.current?.focus();
  }, []);
  const startEditing = useCallback((): void => setEditing(true), []);
  const dismissEditing = useCallback((): void => setEditing(false), []);
  const stopEditing = useCallback((): void => {
    dismissEditing();
    queueMicrotask(() => editRef.current?.focus());
  }, [dismissEditing]);
  const pointerDown = useCallback(
    (event: PointerEvent<HTMLButtonElement>): void => {
      if (event.button !== 0) {
        return;
      }
      event.preventDefault();
      event.currentTarget.focus();
      event.currentTarget.setPointerCapture(event.pointerId);
      sort?.start(id);
    },
    [id, sort],
  );
  const pointerMove = useCallback(
    (event: PointerEvent<HTMLButtonElement>): void => {
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        sort?.move(event.clientX, event.clientY);
      }
    },
    [sort],
  );
  const pointerUp = useCallback(
    (event: PointerEvent<HTMLButtonElement>): void => {
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId);
        sort?.drop();
      }
    },
    [sort],
  );
  const cancelDrag = useCallback((): void => sort?.cancel(), [sort]);
  const keyDown = useCallback(
    (event: KeyboardEvent<HTMLButtonElement>): void => {
      if (event.key === "ArrowUp" || event.key === "ArrowDown") {
        event.preventDefault();
        let direction: "up" | "down" = "up";
        if (event.key === "ArrowDown") {
          direction = "down";
        }
        sort?.keyboard(id, direction);
      } else if (event.key === "Escape") {
        sort?.cancel();
      }
    },
    [id, sort],
  );
  return (
    <li
      className="editable-row"
      data-list-item={id}
      data-completed={checked === true}
      data-dragging={sort?.dragging === id}
      data-drop-before={sort?.dragging !== undefined && sort.before === id}
    >
      {checked !== undefined && (
        <TaskCheck
          checked={checked}
          disabled={disabled}
          label={toggleLabel}
          onChange={onToggle}
        />
      )}
      {editing === false && leading !== undefined && (
        <span className="editable-leading">{leading}</span>
      )}
      {editing === true && (
        <TextEditor
          initial={text}
          editor={editor}
          disabled={disabled}
          onSave={onSave}
          onCancel={stopEditing}
          onDismiss={dismissEditing}
        />
      )}
      {editing === false && (
        <Button
          ref={editRef}
          variant="quiet"
          className="editable-text"
          aria-label={EDITABLE_LIST_COPY.edit(editLabel, text)}
          onClick={startEditing}
          disabled={disabled || checked === true}
        >
          <Marked text={text} match={match} />
        </Button>
      )}
      <span className="editable-actions">
        {badge}
        {sort !== undefined && (
          <Button
            variant="quiet"
            className="editable-grip"
            data-reorder-handle={true}
            aria-label={EDITABLE_LIST_COPY.reorder(text)}
            title={EDITABLE_LIST_COPY.dragHint}
            disabled={disabled}
            onPointerDown={pointerDown}
            onPointerMove={pointerMove}
            onPointerUp={pointerUp}
            onPointerCancel={cancelDrag}
            onKeyDown={keyDown}
          >
            <Icon name="grip" />
          </Button>
        )}
        <DropdownMenu.Root modal={false}>
          <DropdownMenu.Trigger asChild={true}>
            <Button
              ref={moreRef}
              variant="quiet"
              className="editable-more"
              aria-label={actionsLabel}
              title={actionsLabel}
              disabled={disabled}
            >
              <Icon name="more" />
            </Button>
          </DropdownMenu.Trigger>
          <DropdownMenu.Content
            className="editable-menu"
            align="end"
            onCloseAutoFocus={keepFocusForSplit}
          >
            {menuLabel !== undefined && (
              <DropdownMenu.Label className="editable-menu-label">
                {menuLabel}
              </DropdownMenu.Label>
            )}
            {split !== undefined && (
              <DropdownMenu.Item
                className="editable-menu-item"
                onSelect={startSplitting}
              >
                <Icon name="split" />
                {split.label}
              </DropdownMenu.Item>
            )}
            {children}
          </DropdownMenu.Content>
        </DropdownMenu.Root>
        {split !== undefined && (
          <SplitDialog
            open={splitting}
            onOpenChange={setSplitting}
            onCloseAutoFocus={returnFocus}
            text={text}
            editor={editor}
            split={split}
          />
        )}
      </span>
      {editing === false && detail !== undefined && (
        <span className="editable-detail">{detail}</span>
      )}
    </li>
  );
}

// The editor for a new list item, open until it saves or the user cancels
// or clicks away. onCancel runs after a save or a cancel, where the opener
// takes focus back; onDismiss runs after a click away.
function NewListItem({
  editor,
  disabled,
  onSave,
  onCancel,
  onDismiss,
}: {
  readonly editor: EditorOptions;
  readonly disabled: boolean;
  readonly onSave: (text: string) => Promise<boolean>;
  readonly onCancel: () => void;
  readonly onDismiss: () => void;
}): JSX.Element {
  return (
    <div className="editable-add-form">
      <Icon name="plus" />
      <TextEditor
        initial=""
        editor={editor}
        disabled={disabled}
        onSave={onSave}
        onCancel={onCancel}
        onDismiss={onDismiss}
      />
    </div>
  );
}

function AddListItem({
  label,
  editor,
  disabled,
  onSave,
}: {
  readonly label: string;
  readonly editor: EditorOptions;
  readonly disabled: boolean;
  readonly onSave: (text: string) => Promise<boolean>;
}): JSX.Element {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const expand = useCallback((): void => setOpen(true), []);
  const dismiss = useCallback((): void => setOpen(false), []);
  const collapse = useCallback((): void => {
    dismiss();
    queueMicrotask(() => triggerRef.current?.focus());
  }, [dismiss]);
  if (open === true) {
    return (
      <NewListItem
        editor={editor}
        disabled={disabled}
        onSave={onSave}
        onCancel={collapse}
        onDismiss={dismiss}
      />
    );
  }
  return (
    <Button
      ref={triggerRef}
      variant="quiet"
      className="editable-add"
      onClick={expand}
      disabled={disabled}
    >
      <Icon name="plus" />
      {label}
    </Button>
  );
}

// A heading in a row's menu, over the choices after it.
function EditableListMenuLabel({
  children,
}: {
  readonly children: ReactNode;
}): JSX.Element {
  return (
    <DropdownMenu.Label className="editable-menu-label">
      {children}
    </DropdownMenu.Label>
  );
}

function EditableListAction({
  children,
  icon,
  onSelect,
  disabled = false,
  label,
}: {
  readonly children: ReactNode;
  readonly icon: "trash" | "checklist" | "repeat" | "chevron-right";
  readonly onSelect: () => Promise<void>;
  readonly disabled?: boolean;
  readonly label?: string;
}): JSX.Element {
  return (
    <DropdownMenu.Item
      className="editable-menu-item"
      onSelect={onSelect}
      disabled={disabled}
      aria-label={label}
    >
      <Icon name={icon} />
      {children}
    </DropdownMenu.Item>
  );
}

export {
  AddListItem,
  EditableList,
  EditableListAction,
  EditableListMenuLabel,
  EditableListRow,
  EditableListScope,
  NewListItem,
};
