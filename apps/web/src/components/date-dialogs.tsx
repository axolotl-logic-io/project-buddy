"use client";

import { type JSX, useCallback, useRef, useState } from "react";
import { DateDialog } from "@/components/date-dialog.tsx";
import { dayWords } from "@/components/date-words.ts";
import type { DateDialogPurpose, DateDraft } from "@/components/dated.ts";
import type { ListChanges } from "@/components/list-changes.ts";
import { sameText } from "@/lists/list.ts";
import type { ListItemChange } from "@/lists/list-item.ts";
import type { ListItem } from "@/lists/list-item-store.ts";
import type { MoveList } from "@/lists/list-move-choices.ts";
import type { List } from "@/lists/list-store.ts";
import type { LocalDate } from "@/streaks/streaks.ts";
import { DATES_COPY } from "@/ui/copy/dates.ts";
import { LISTS_COPY } from "@/ui/copy/lists.ts";

const COPY: typeof DATES_COPY.dialog = DATES_COPY.dialog;

// Capture the scroll and day when an operation opens. Only the draft
// changes while the dialog is open.
interface DateOperation {
  readonly list: List;
  readonly today: LocalDate;
  readonly draft: DateDraft;
  readonly purpose: DateDialogPurpose;
  readonly change: (draft: DateDraft) => ListItemChange;
  readonly status: (text: string, day: string) => string;
  readonly move?: true;
  readonly statusDay?: LocalDate;
  readonly editing?: ListItem["id"];
}
const SAVE_DATE: Omit<DateDialogPurpose, "title"> = {
  submit: COPY.save,
  saving: COPY.saving,
};

// A list's dialogs for its dates, one open at a time: Add a date, Change
// date and a move into a Dates list. Each saves through changes with a
// status naming the day, and once saved closes, calls onSaved and marks the
// date as fresh. Closing gives focus back to the control that opened it.
interface DateDialogs {
  // Opens Add a date with text.
  readonly add: (text: string, opener: HTMLElement | null) => void;
  // Opens Change date on one of the list's dates.
  readonly change: (item: ListItem, opener: HTMLElement | null) => void;
  // Opens the dialog that moves a list item into a Dates list.
  readonly move: (
    item: ListItem,
    destination: MoveList,
    opener: HTMLElement | null,
    fallback: HTMLElement | null,
  ) => void;
  // The date saved last, which the list marks.
  readonly fresh: DateDraft | undefined;
  readonly dialog: JSX.Element | undefined;
}

function useDateDialogs({
  list,
  contents,
  today,
  changes,
  onSaved,
}: {
  readonly list: List;
  // The list's items, which a new date mustn't repeat.
  readonly contents: readonly ListItem[];
  // The quest's today, or undefined when no date is shown.
  readonly today: LocalDate | undefined;
  readonly changes: Pick<ListChanges, "runOn">;
  // Called with each draft once it is saved, and the status that says so.
  readonly onSaved?: (draft: DateDraft, status: string) => void;
}): DateDialogs {
  const [opened, setOpened] = useState<DateOperation | undefined>();
  const [open, setOpen] = useState<boolean>(false);
  const [fresh, setFresh] = useState<DateDraft | undefined>();
  const openerRef = useRef<HTMLElement | null>(null);
  const fallbackRef = useRef<HTMLElement | null>(null);
  const { runOn } = changes;
  const show = useCallback(
    (
      operation: DateOperation,
      opener: HTMLElement | null,
      fallback: HTMLElement | null = null,
    ): void => {
      openerRef.current = opener;
      fallbackRef.current = fallback;
      setOpened(operation);
      setOpen(true);
    },
    [],
  );
  const add = useCallback(
    (text: string, opener: HTMLElement | null): void => {
      if (today !== undefined) {
        show(
          {
            list,
            today,
            draft: { text, day: today },
            purpose: {
              title: COPY.addTitle(list.name),
              submit: COPY.add,
              saving: COPY.adding,
            },
            change: (draft: DateDraft): ListItemChange => ({
              kind: "add",
              ...draft,
            }),
            status: DATES_COPY.added,
          },
          opener,
        );
      }
    },
    [list, show, today],
  );
  const change = useCallback(
    ({ id, text, day }: ListItem, opener: HTMLElement | null): void => {
      if (today !== undefined && day !== null) {
        show(
          {
            list,
            today,
            draft: { text, day },
            purpose: { ...SAVE_DATE, title: COPY.changeTitle },
            change: (draft: DateDraft): ListItemChange => ({
              kind: "date",
              id,
              ...draft,
            }),
            status: DATES_COPY.changed,
            editing: id,
          },
          opener,
        );
      }
    },
    [list, show, today],
  );
  const move = useCallback(
    (
      { id, text }: ListItem,
      destination: MoveList,
      opener: HTMLElement | null,
      fallback: HTMLElement | null,
    ): void => {
      if (today === undefined) {
        return;
      }
      const { today: destinationDay, id: destinationQuest } = destination.quest;
      show(
        {
          list,
          today: destinationDay,
          statusDay: today,
          draft: { text, day: destinationDay },
          purpose: {
            ...SAVE_DATE,
            title: LISTS_COPY.chooseMoveDay(destination.list.name),
          },
          change: ({ day }: DateDraft): ListItemChange => ({
            kind: "move",
            id,
            destination: destination.list.id,
            destinationQuest,
            day,
          }),
          status: (name: string, day: string): string =>
            DATES_COPY.moved(name, destination.list.name, day),
          move: true,
        },
        opener,
        fallback,
      );
    },
    [list, show, today],
  );
  // Another date in the list with the same text on the same day.
  const check = useCallback(
    ({ text, day }: DateDraft): string | undefined => {
      if (opened === undefined || opened.move === true) {
        return;
      }
      const same = contents.find(
        (item) =>
          item.day === day &&
          sameText(item, text) &&
          item.id !== opened.editing,
      );
      if (same === undefined) {
        return;
      }
      return COPY.already(same.text, dayWords(day, opened.today).inStatus);
    },
    [contents, opened],
  );
  const save = useCallback(
    async (
      draft: DateDraft,
      formProblem: (problem: string) => void,
    ): Promise<void> => {
      if (opened === undefined) {
        return;
      }
      const status = opened.status(
        draft.text,
        dayWords(draft.day, opened.statusDay ?? opened.today).inStatus,
      );
      const saved = await runOn(opened.list, opened.change(draft), {
        status,
        formProblem,
      });
      if (!saved) {
        return;
      }
      setOpen(false);
      if (opened.move !== true) {
        setFresh(draft);
      }
      onSaved?.(draft, status);
    },
    [onSaved, opened, runOn],
  );
  const closed = useCallback((event: Event): void => {
    const opener = openerRef.current;
    if (opener?.isConnected === true) {
      event.preventDefault();
      opener.focus();
    } else if (fallbackRef.current !== null) {
      event.preventDefault();
      fallbackRef.current.focus();
    }
  }, []);
  let dialog: JSX.Element | undefined;
  if (opened !== undefined) {
    dialog = (
      <DateDialog
        open={open}
        onOpenChange={setOpen}
        purpose={opened.purpose}
        draft={opened.draft}
        fixedText={opened.move === true}
        today={opened.today}
        check={check}
        onSave={save}
        onClosed={closed}
      />
    );
  }
  return { add, change, move, fresh, dialog };
}

export type { DateDialogs };
export { useDateDialogs };
