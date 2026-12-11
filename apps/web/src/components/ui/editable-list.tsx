"use client";

import {
  type ChangeEvent,
  createContext,
  type JSX,
  type KeyboardEvent,
  type ReactNode,
  use,
  useCallback,
  useEffect,
  useEffectEvent,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { reportAsyncEventFailure } from "@/components/async-event.ts";
import { ActionsMenu, MenuAction } from "@/components/ui/actions-menu.tsx";
import { AddRowButton, Button } from "@/components/ui/button.tsx";
import type {
  EditorOptions,
  SplitOptions,
} from "@/components/ui/editable-list-contract.ts";
import { Alert } from "@/components/ui/form-message.tsx";
import { Icon } from "@/components/ui/icon.tsx";
import {
  ReorderableItem,
  ReorderableList,
  ReorderHandle,
} from "@/components/ui/reorderable-list.tsx";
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
SaveQueueContext.displayName = "Save Queue";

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
  return <SaveQueueContext value={queue}>{children}</SaveQueueContext>;
}

// A list of editable rows, which people may reorder when onMove is given
// (ReorderableList). As cards, the rows wrap into a grid, such as a tally
// list's counter cards.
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
  return (
    <ReorderableList
      label={label}
      className="editable-list flex min-w-0 flex-col gap-0 font-body in-[:is(.list-page,.list-section)]:text-base text-sm data-[layout=cards]:grid data-[layout=cards]:grid-cols-editable-cards data-[layout=cards]:gap-3"
      layout={layout}
      onMove={onMove}
    >
      {children}
    </ReorderableList>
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
  const queue = use(SaveQueueContext);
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
      function mounted(): boolean {
        return formRef.current !== null;
      }
      async function persist(): Promise<boolean> {
        try {
          if (!(mounted() && (await saveRef.current(savedText)))) {
            return false;
          }
          if (!mounted()) {
            return true;
          }
          if (dismiss || clickedAwayRef.current) {
            onDismiss();
          } else {
            onCancel();
          }
          return true;
        } catch {
          setProblem(EDITABLE_LIST_COPY.saveFailed);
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
      .catch(() => {
        setProblem(EDITABLE_LIST_COPY.saveFailed);
      });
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
    return (): void => {
      parent.removeEventListener("submit", submitOuter, true);
    };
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
  const editWithKey = useCallback(
    (event: KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>): void => {
      reportAsyncEventFailure(keyDown(event));
    },
    [keyDown],
  );
  const submitEdit = useCallback((): void => {
    reportAsyncEventFailure(submit());
  }, [submit]);
  const dismissOnClick = useEffectEvent((): void => {
    clickedAwayRef.current = true;
    save(true).catch(() => {
      setProblem(EDITABLE_LIST_COPY.saveFailed);
    });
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
    <fieldset
      ref={formRef}
      className="editable-form col-start-1 flex min-w-0 flex-wrap items-start group-has-[.task-check]/edit-row:col-start-2"
      aria-label={editor.label}
    >
      <label className="sr-only" htmlFor={inputId}>
        {editor.label}
      </label>
      <Field
        ref={focus}
        id={inputId}
        className="input-field min-h-(--target-size) w-full min-w-0 grow basis-32 rounded-none border-0 bg-transparent px-0 py-2.5 text-foreground text-sm placeholder:text-muted disabled:cursor-not-allowed disabled:opacity-60 [&:is(textarea)]:min-h-three-targets [&:is(textarea)]:basis-full [&:is(textarea)]:resize-y"
        value={text}
        onChange={change}
        onKeyDown={editWithKey}
        placeholder={editor.placeholder}
        aria-invalid={problem !== undefined}
        aria-describedby={describedBy}
        maxLength={editor.maxLength * 2}
        disabled={disabled}
      />
      <Button
        type="button"
        onClick={submitEdit}
        variant="icon"
        aria-label={editor.save}
        title={editor.save}
        disabled={disabled}
      >
        <Icon name="check" />
      </Button>
      <Button
        variant="icon"
        onClick={onCancel}
        aria-label={editor.cancel}
        title={editor.cancel}
        disabled={disabled}
      >
        <Icon name="close" />
      </Button>
      {problem !== undefined && (
        <Alert className="basis-full pb-2" id={problemId}>
          {problem}
        </Alert>
      )}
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
      <mark className="rounded-bar bg-primary/35 px-px text-inherit">
        {text.slice(at, end)}
      </mark>
      {text.slice(end)}
    </span>
  );
}

function EditableListRow({
  id,
  text,
  editor,
  editLabel,
  editInMenu = false,
  textLink,
  pageHeading = false,
  onEdit,
  move,
  afterMove,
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
  readonly editInMenu?: boolean;
  readonly textLink?:
    | {
        readonly href: string;
        readonly label: string;
        readonly count?: string;
      }
    | undefined;
  readonly pageHeading?: boolean;
  readonly onEdit?: ((opener: HTMLElement) => void) | undefined;
  readonly actionsLabel: string;
  readonly menuLabel?: string | undefined;
  readonly disabled: boolean;
  readonly onSave: (text: string) => Promise<boolean>;
  readonly children: ReactNode;
  readonly afterMove?: ReactNode;
  readonly move?:
    | {
        readonly label: string;
        readonly show: (opener: HTMLElement | null) => void;
      }
    | undefined;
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
  const [editing, setEditing] = useState(false);
  const [splitting, setSplitting] = useState(false);
  const editRef = useRef<HTMLButtonElement>(null);
  const moreRef = useRef<HTMLButtonElement>(null);
  const focusTakenRef = useRef(false);
  const startSplitting = useCallback((): void => {
    setSplitting(true);
  }, []);
  // The dialog takes focus from the closing menu, and gives it back to the
  // menu's button.
  const keepFocusForSplit = useCallback(
    (event: Event): void => {
      if (splitting === true || focusTakenRef.current === true) {
        focusTakenRef.current = false;
        event.preventDefault();
      }
    },
    [splitting],
  );
  const returnFocus = useCallback((event: Event): void => {
    event.preventDefault();
    moreRef.current?.focus();
  }, []);
  const startEditing = useCallback((): void => {
    setEditing(true);
  }, []);
  const editFrom = useCallback(
    (opener: HTMLElement | null): void => {
      if (onEdit === undefined) {
        startEditing();
      } else if (opener !== null) {
        onEdit(opener);
      }
    },
    [onEdit, startEditing],
  );
  const editFromMenu = useCallback((): void => {
    focusTakenRef.current = true;
    editFrom(moreRef.current);
  }, [editFrom]);
  const moveFromMenu = useCallback((): void => {
    focusTakenRef.current = true;
    move?.show(moreRef.current);
  }, [move]);
  const editText = useCallback((): void => {
    editFrom(editRef.current);
  }, [editFrom]);
  const dismissEditing = useCallback((): void => {
    setEditing(false);
  }, []);
  const stopEditing = useCallback((): void => {
    dismissEditing();
    queueMicrotask(() => {
      if (editRef.current?.disabled === false) {
        editRef.current.focus();
      } else {
        moreRef.current?.focus();
      }
    });
  }, [dismissEditing]);
  const toggleItem = useCallback((): void => {
    reportAsyncEventFailure(onToggle?.());
  }, [onToggle]);
  let toggle: (() => void) | undefined;
  if (onToggle !== undefined) {
    toggle = toggleItem;
  }
  const textStyle =
    "editable-text min-w-0 wrap-anywhere whitespace-pre-wrap font-body font-normal text-foreground group-data-[completed=true]/edit-row:text-muted group-data-[completed=true]/edit-row:line-through group-has-[.date-mark[data-today=true]]/edit-row:font-bold in-[.date-past]:text-muted in-[.editable-list[data-layout=cards]]:font-semibold";
  const rowStyle =
    "editable-row group/edit-row in-[:is(.list-page,.list-section)]:[.editable-row+&]:border-line/30 in-[:is(.list-page,.list-section)]:[.editable-row+&]:border-t relative grid min-w-0 grid-cols-row-actions items-start rounded-control hover:bg-field/60 focus-within:bg-field/60 has-[.task-check]:grid-cols-control-row has-[:is([data-text-list-marker])]:grid-cols-control-row has-[:is([data-text-list-marker])]:gap-x-2 has-[.date-mark]:grid-cols-control-row has-[.date-mark]:gap-x-1 has-[.date-mark]:py-0.5 has-[.date-mark[data-today=true]]:bg-accent/14 has-[.date-mark[data-fresh=true]]:inset-ring-2 has-[.date-mark[data-fresh=true]]:inset-ring-accent in-[.editable-list[data-layout=cards]]:border in-[.editable-list[data-layout=cards]]:border-line/60 in-[.editable-list[data-layout=cards]]:bg-surface in-[.editable-list[data-layout=cards]]:px-3 in-[.editable-list[data-layout=cards]]:pb-3 in-[.editable-list[data-layout=cards]]:hover:bg-surface in-[.editable-list[data-layout=cards]]:focus-within:bg-surface";
  let linkedRow = "";
  let actions = "flex items-center";
  let detailLayout =
    "col-start-1 -col-end-1 -mt-1.5 min-w-0 pb-2.5 group-has-[.task-check]/edit-row:col-start-2 group-has-[.date-mark]/edit-row:col-start-2 group-has-[.date-mark]/edit-row:col-end-3 in-[.editable-list[data-layout=cards]]:mt-0 in-[.editable-list[data-layout=cards]]:pb-0";
  if (textLink !== undefined && editing === false) {
    linkedRow =
      "max-item-actions:grid-cols-1 max-item-actions:has-[.task-check]:grid-cols-row-leading max-item-actions:has-[.editable-leading]:grid-cols-row-leading";
    actions +=
      " max-item-actions:col-start-1 max-item-actions:-col-end-1 max-item-actions:justify-end";
    detailLayout += " max-item-actions:-col-end-1";
  }
  if (pageHeading === true) {
    actions += " justify-end";
  }
  let headingClass = `${textStyle} py-2`;
  if (editing === true) {
    headingClass = "sr-only";
  }
  const contents = (
    <>
      {checked !== undefined && (
        <TaskCheck
          checked={checked}
          disabled={disabled}
          label={toggleLabel}
          onChange={toggle}
        />
      )}
      {editing === false && leading !== undefined && (
        <span className="editable-leading min-w-0 has-[.date-mark]:row-span-2 has-[.date-mark]:self-center">
          {leading}
        </span>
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
      {pageHeading === true && (
        <div className={headingClass}>
          {menuLabel !== undefined && (
            <p className="mb-1 text-muted text-sm">{menuLabel}</p>
          )}
          <h2 className="wrap-anywhere whitespace-pre-wrap font-heading font-semibold text-page-heading-phone leading-tight sm:text-page-heading">
            {text}
          </h2>
        </div>
      )}
      {editing === false && textLink !== undefined && (
        <a
          className={`${textStyle} block min-h-(--target-size) list-item-link rounded-action py-2.5 [&>span:first-child]:underline [&>span:first-child]:underline-offset-4`}
          aria-label={textLink.label}
          href={textLink.href}
          target="_blank"
          rel="noopener"
        >
          <Marked text={text} match={match} />
          {textLink.count !== undefined && (
            <span className="mt-1 flex items-center gap-1.5 text-muted text-xs no-underline">
              <Icon className="size-3.5" line="glyph" name="list-quick-note" />{" "}
              {textLink.count}
            </span>
          )}
        </a>
      )}
      {editing === false && textLink === undefined && pageHeading === false && (
        <Button
          ref={editRef}
          variant="quiet"
          className={`${textStyle} justify-start px-0 py-2.5 text-start no-underline hover:underline disabled:opacity-100`}
          aria-label={EDITABLE_LIST_COPY.edit(editLabel, text)}
          onClick={editText}
          disabled={disabled || checked === true}
        >
          <Marked text={text} match={match} />
        </Button>
      )}
      <span className={actions}>
        {badge}
        <ReorderHandle id={id} text={text} disabled={disabled} />
        <ActionsMenu
          label={actionsLabel}
          heading={menuLabel}
          disabled={disabled}
          triggerRef={moreRef}
          onCloseAutoFocus={keepFocusForSplit}
        >
          {editInMenu === true && (
            <MenuAction icon="pencil" onSelect={editFromMenu}>
              {editLabel}
            </MenuAction>
          )}
          {split !== undefined && (
            <MenuAction icon="split" onSelect={startSplitting}>
              {split.label}
            </MenuAction>
          )}
          {children}
          {move !== undefined && (
            <MenuAction icon="move-item" onSelect={moveFromMenu}>
              {move.label}
            </MenuAction>
          )}
          {afterMove}
        </ActionsMenu>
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
        <span className={detailLayout}>{detail}</span>
      )}
    </>
  );
  if (pageHeading === true) {
    return (
      <div className={rowStyle} data-completed={checked === true}>
        {contents}
      </div>
    );
  }
  return (
    <ReorderableItem
      id={id}
      className={`${rowStyle} ${linkedRow}`}
      data-completed={checked === true}
    >
      {contents}
    </ReorderableItem>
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
    <div className="grid min-w-0 grid-cols-row-leading items-start rounded-control bg-field/60">
      <Icon
        className="size-(--target-size) justify-center text-muted"
        line="glyph"
        name="plus"
      />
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
  const expand = useCallback((): void => {
    setOpen(true);
  }, []);
  const dismiss = useCallback((): void => {
    setOpen(false);
  }, []);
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
    <AddRowButton
      ref={triggerRef}
      className="w-full text-left"
      onClick={expand}
      disabled={disabled}
    >
      {label}
    </AddRowButton>
  );
}

export { AddListItem, EditableList, EditableListRow, EditableListScope };
