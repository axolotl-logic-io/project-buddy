"use client";

import { type JSX, type ReactNode, useCallback, useRef, useState } from "react";
import { reportAsyncEventFailure } from "@/components/async-event.ts";
import { ActionsMenu, MenuAction } from "@/components/ui/actions-menu.tsx";
import { Button } from "@/components/ui/button.tsx";
import type {
  EditorOptions,
  SplitOptions,
} from "@/components/ui/editable-list-contract.ts";
import {
  ReorderableItem,
  ReorderableList,
  ReorderHandle,
} from "@/components/ui/placement.tsx";
import { SplitDialog } from "@/components/ui/split-dialog.tsx";
import { TaskCheck } from "@/components/ui/task-check.tsx";
import { EDITABLE_LIST_COPY } from "@/ui/copy/editable-list.ts";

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
  onEdit,
  move,
  afterMove,
  actionsLabel,
  menuLabel,
  disabled,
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
  readonly onEdit: (opener: HTMLElement) => void;
  readonly actionsLabel: string;
  readonly menuLabel?: string | undefined;
  readonly disabled: boolean;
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
  // More about the item, such as a tally's counter.
  readonly detail?: ReactNode;
  // A Split action at the top of the menu, which opens a dialog that
  // replaces the item with parts.
  readonly split?: SplitOptions | undefined;
  // Text being searched for, marked where the item's text holds it.
  readonly match?: string;
}): JSX.Element {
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
  const editFromMenu = useCallback((): void => {
    focusTakenRef.current = true;
    if (moreRef.current !== null) {
      onEdit(moreRef.current);
    }
  }, [onEdit]);
  const moveFromMenu = useCallback((): void => {
    focusTakenRef.current = true;
    move?.show(moreRef.current);
  }, [move]);
  const editText = useCallback((): void => {
    if (editRef.current !== null) {
      onEdit(editRef.current);
    }
  }, [onEdit]);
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
    "editable-row group/edit-row in-[:is(.list-page,.list-section)]:[.editable-row+&]:border-line/30 in-[:is(.list-page,.list-section)]:[.editable-row+&]:border-t relative grid min-w-0 grid-cols-row-actions max-item-actions:grid-cols-1 max-item-actions:has-[.task-check]:grid-cols-row-leading max-item-actions:has-[.editable-leading]:grid-cols-row-leading items-start rounded-control hover:bg-field/60 focus-within:bg-field/60 has-[.task-check]:grid-cols-control-row has-[:is([data-text-list-marker])]:grid-cols-control-row has-[:is([data-text-list-marker])]:gap-x-2 has-[.date-mark]:grid-cols-control-row has-[.date-mark]:gap-x-1 has-[.date-mark]:py-0.5 has-[.date-mark[data-today=true]]:bg-accent/14 has-[.date-mark[data-fresh=true]]:inset-ring-2 has-[.date-mark[data-fresh=true]]:inset-ring-accent in-[.editable-list[data-layout=cards]]:border in-[.editable-list[data-layout=cards]]:border-line/60 in-[.editable-list[data-layout=cards]]:bg-surface in-[.editable-list[data-layout=cards]]:px-3 in-[.editable-list[data-layout=cards]]:pb-3 in-[.editable-list[data-layout=cards]]:hover:bg-surface in-[.editable-list[data-layout=cards]]:focus-within:bg-surface";
  return (
    <ReorderableItem
      id={id}
      className={rowStyle}
      data-completed={checked === true}
    >
      {checked !== undefined && (
        <TaskCheck
          checked={checked}
          disabled={disabled}
          label={toggleLabel}
          onChange={toggle}
        />
      )}
      {leading !== undefined && (
        <span className="editable-leading min-w-0 has-[.date-mark]:row-span-2 has-[.date-mark]:self-center">
          {leading}
        </span>
      )}
      <Button
        ref={editRef}
        variant="quiet"
        className={`${textStyle} justify-start px-0 py-2.5 text-start`}
        aria-label={EDITABLE_LIST_COPY.edit(editLabel, text)}
        onClick={editText}
        aria-haspopup="dialog"
        disabled={disabled}
      >
        <Marked text={text} match={match} />
      </Button>
      <span className="flex items-center max-item-actions:col-start-1 max-item-actions:-col-end-1 max-item-actions:justify-end">
        {badge}
        <ReorderHandle id={id} text={text} disabled={disabled} />
        <ActionsMenu
          label={actionsLabel}
          heading={menuLabel}
          disabled={disabled}
          triggerRef={moreRef}
          onCloseAutoFocus={keepFocusForSplit}
        >
          <MenuAction icon="pencil" onSelect={editFromMenu}>
            {editLabel}
          </MenuAction>
          {split !== undefined && (
            <MenuAction icon="split" onSelect={startSplitting}>
              {split.label}
            </MenuAction>
          )}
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
      {detail !== undefined && (
        <span className="col-start-1 -col-end-1 -mt-1.5 in-[.editable-list[data-layout=cards]]:mt-0 min-w-0 in-[.editable-list[data-layout=cards]]:pb-0 pb-2.5 group-has-[.date-mark]/edit-row:col-start-2 group-has-[.task-check]/edit-row:col-start-2 group-has-[.date-mark]/edit-row:col-end-3 max-item-actions:-col-end-1">
          {detail}
        </span>
      )}
    </ReorderableItem>
  );
}

export { EditableList, EditableListRow };
