"use client";

import { type JSX, useCallback, useRef, useState } from "react";
import { DateDialog } from "@/components/date-dialog.tsx";
import { dayWords } from "@/components/date-words.ts";
import type { DateDialogPurpose, DateDraft } from "@/components/dated.ts";
import type { ListChanges } from "@/components/list-changes.ts";
import type { ListItemChange } from "@/lists/list-item.ts";
import type { ListItem } from "@/lists/list-item-store.ts";
import type { MoveList } from "@/lists/list-move-choices.ts";
import type { List } from "@/lists/list-store.ts";
import type { LocalDate } from "@/streaks/streaks.ts";
import { DATES_COPY } from "@/ui/copy/dates.ts";
import { LISTS_COPY } from "@/ui/copy/lists.ts";

const COPY: typeof DATES_COPY.dialog = DATES_COPY.dialog;

// What the open dialog does: adds a date to the list, changes one of its
// dates, or moves a list item into a Dates list as a date.
type Opened =
  | { readonly kind: "add"; readonly draft: DateDraft }
  | {
      readonly kind: "change";
      readonly item: ListItem;
      readonly draft: DateDraft;
    }
  | {
      readonly kind: "move";
      readonly item: ListItem;
      readonly destination: MoveList;
      readonly draft: DateDraft;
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

function purposeOf(opened: Opened, list: List): DateDialogPurpose {
  if (opened.kind === "add") {
    return {
      title: COPY.addTitle(list.name),
      submit: COPY.add,
      saving: COPY.adding,
    };
  }
  if (opened.kind === "change") {
    return { title: COPY.changeTitle, submit: COPY.save, saving: COPY.saving };
  }
  return {
    title: LISTS_COPY.chooseMoveDay(opened.destination.list.name),
    submit: COPY.save,
    saving: COPY.saving,
  };
}

// The change a draft saves.
function changeOf(opened: Opened, { text, day }: DateDraft): ListItemChange {
  switch (opened.kind) {
    case "add":
      return { kind: "add", text, day };
    case "change":
      return { kind: "date", id: opened.item.id, text, day };
    case "move":
      return {
        kind: "move",
        id: opened.item.id,
        destination: opened.destination.list.id,
        destinationQuest: opened.destination.quest.id,
        day,
      };
    default: {
      const exhaustive: never = opened;
      return exhaustive;
    }
  }
}

// The status that says what a saved draft did.
function statusOf(opened: Opened, draft: DateDraft, today: LocalDate): string {
  const { inStatus } = dayWords(draft.day, today);
  switch (opened.kind) {
    case "add":
      return DATES_COPY.added(draft.text, inStatus);
    case "change":
      return DATES_COPY.changed(draft.text, inStatus);
    case "move":
      return DATES_COPY.moved(
        draft.text,
        opened.destination.list.name,
        inStatus,
      );
    default: {
      const exhaustive: never = opened;
      return exhaustive;
    }
  }
}

function useDateDialogs({
  list,
  contents,
  today,
  changes,
  onSaved,
}: {
  // The list the dialogs save in, or undefined when there is none.
  readonly list: List | undefined;
  // The list's items, which a new date mustn't repeat.
  readonly contents: readonly ListItem[];
  // The quest's today, or undefined when no date is shown.
  readonly today: LocalDate | undefined;
  readonly changes: Pick<ListChanges, "runOn" | "problem">;
  // Called with each draft once it is saved, and the status that says so.
  readonly onSaved?: (draft: DateDraft, status: string) => void;
}): DateDialogs {
  const [opened, setOpened] = useState<Opened | undefined>();
  const [open, setOpen] = useState<boolean>(false);
  const [fresh, setFresh] = useState<DateDraft | undefined>();
  const openerRef = useRef<HTMLElement | null>(null);
  const fallbackRef = useRef<HTMLElement | null>(null);
  const { runOn, problem } = changes;
  const show = useCallback((next: Opened, opener: HTMLElement | null): void => {
    openerRef.current = opener;
    fallbackRef.current = null;
    setOpened(next);
    setOpen(true);
  }, []);
  const add = useCallback(
    (text: string, opener: HTMLElement | null): void => {
      if (today !== undefined) {
        show({ kind: "add", draft: { text, day: today } }, opener);
      }
    },
    [show, today],
  );
  const change = useCallback(
    (item: ListItem, opener: HTMLElement | null): void => {
      if (item.day !== null) {
        show(
          { kind: "change", item, draft: { text: item.text, day: item.day } },
          opener,
        );
      }
    },
    [show],
  );
  const move = useCallback(
    (
      item: ListItem,
      destination: MoveList,
      opener: HTMLElement | null,
      fallback: HTMLElement | null,
    ): void => {
      show(
        {
          kind: "move",
          item,
          destination,
          draft: { text: item.text, day: destination.quest.today },
        },
        opener,
      );
      fallbackRef.current = fallback;
    },
    [show],
  );
  // Another date in the list with the same text on the same day.
  const check = useCallback(
    ({ text, day }: DateDraft): string | undefined => {
      if (today === undefined || opened?.kind === "move") {
        return;
      }
      const same = contents.find(
        (item) =>
          item.day === day &&
          item.text.toLocaleLowerCase() === text.toLocaleLowerCase() &&
          (opened?.kind !== "change" || item.id !== opened.item.id),
      );
      if (same === undefined) {
        return;
      }
      return COPY.already(same.text, dayWords(day, today).inStatus);
    },
    [contents, opened, today],
  );
  const save = useCallback(
    async (draft: DateDraft): Promise<boolean> => {
      if (opened === undefined || today === undefined || list === undefined) {
        return false;
      }
      const status = statusOf(opened, draft, today);
      const saved = await runOn(list, changeOf(opened, draft), { status });
      if (!saved) {
        return false;
      }
      setOpen(false);
      if (opened.kind !== "move") {
        setFresh(draft);
      }
      onSaved?.(draft, status);
      return true;
    },
    [list, onSaved, opened, runOn, today],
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
  let dialogDay = today;
  if (opened?.kind === "move") {
    dialogDay = opened.destination.quest.today;
  }
  if (opened !== undefined && today !== undefined && list !== undefined) {
    dialog = (
      <DateDialog
        open={open}
        onOpenChange={setOpen}
        purpose={purposeOf(opened, list)}
        draft={opened.draft}
        fixedText={opened.kind === "move"}
        today={dialogDay ?? today}
        check={check}
        problem={problem}
        onSave={save}
        onClosed={closed}
      />
    );
  }
  return { add, change, move, fresh, dialog };
}

export type { DateDialogs };
export { useDateDialogs };
