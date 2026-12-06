"use client";

import { type JSX, useCallback, useRef, useState } from "react";
import { reportAsyncEventFailure } from "@/components/async-event.ts";
import { DateDialog } from "@/components/date-dialog.tsx";
import { dayWords } from "@/components/date-words.ts";
import type { DateDraft } from "@/components/dated.ts";
import { HomeAdd } from "@/components/home-add.tsx";
import { editorFor, useListChangeAction } from "@/components/list-changes.ts";
import { Button } from "@/components/ui/button.tsx";
import { Alert, FormStatus } from "@/components/ui/form-message.tsx";
import { NoticeSlot } from "@/components/ui/notice-slot.tsx";
import type { ComingDate, DateList, DateLists } from "@/lists/date-store.ts";
import { sameText } from "@/lists/list.ts";
import { DATES_COPY } from "@/ui/copy/dates.ts";
import { HOME_COPY } from "@/ui/copy/home.ts";
import { LISTS_COPY } from "@/ui/copy/lists.ts";

const DATE_EDITOR = editorFor("date");
const COPY: typeof DATES_COPY.home = DATES_COPY.home;
const DIALOG_COPY: typeof DATES_COPY.dialog = DATES_COPY.dialog;

// The date being added: its list and its draft as the row passed it.
interface Adding {
  readonly list: DateList;
  readonly draft: DateDraft;
}

// Coming Up's add row (use-cases/home.md, use_case_home_add_date): its
// text and Dates list, then Add a date's dialog for the day, which starts
// on the list's quest's today. Once saved, the status names the date, its
// list and its day, with Undo, and the row's field empties and takes focus
// again. Closing the dialog unsaved keeps the text. A date that the list
// already has on that day, among those coming up, is refused in the
// dialog.
function ComingDateAdd({
  lists,
  dates,
}: {
  readonly lists: DateLists;
  readonly dates: readonly ComingDate[];
}): JSX.Element {
  const { runOn, undo, busy, status, problem } = useListChangeAction();
  const [adding, setAdding] = useState<Adding | undefined>();
  const [open, setOpen] = useState<boolean>(false);
  // Settles the row's add once the dialog has closed, so the row takes
  // focus back after it: true when the date was saved.
  const settleRef = useRef<((saved: boolean) => void) | undefined>(undefined);
  const savedRef = useRef(false);
  const noticesRef = useRef<HTMLDivElement>(null);
  const add = useCallback((list: DateList, text: string): Promise<boolean> => {
    settleRef.current?.(false);
    savedRef.current = false;
    setAdding({ list, draft: { text, day: list.today } });
    setOpen(true);
    return new Promise((resolve) => {
      settleRef.current = resolve;
    });
  }, []);
  const check = useCallback(
    ({ text, day }: DateDraft): string | undefined => {
      if (adding === undefined) {
        return;
      }
      const same = dates.find(
        (date) =>
          date.listId === adding.list.id &&
          date.day === day &&
          sameText(date, text),
      );
      if (same === undefined) {
        return;
      }
      return DIALOG_COPY.already(
        same.text,
        dayWords(day, adding.list.today).inStatus,
      );
    },
    [adding, dates],
  );
  const save = useCallback(
    async ({ text, day }: DateDraft): Promise<boolean> => {
      if (adding === undefined) {
        return false;
      }
      const { list } = adding;
      const saved = await runOn(
        { questId: list.questId, listId: list.id },
        { kind: "add", text, day },
        {
          status: COPY.added(
            text,
            HOME_COPY.listName(list.questName, list.name),
            dayWords(day, list.today).inStatus,
          ),
        },
      );
      if (saved) {
        savedRef.current = true;
        setOpen(false);
      }
      return saved;
    },
    [adding, runOn],
  );
  // The row places focus itself once its add settles.
  const closed = useCallback((event: Event): void => {
    event.preventDefault();
    settleRef.current?.(savedRef.current);
    settleRef.current = undefined;
  }, []);
  const undoAdd = useCallback((): void => {
    noticesRef.current?.focus();
    reportAsyncEventFailure(undo?.());
  }, [undo]);
  return (
    <>
      <HomeAdd
        words={{ button: COPY.addDate, field: COPY.field, hint: COPY.hint }}
        validate={DATE_EDITOR.validate}
        choices={lists.choices}
        defaultList={lists.defaultList}
        busy={busy}
        onAdd={add}
      />
      {adding !== undefined && (
        <DateDialog
          open={open}
          onOpenChange={setOpen}
          purpose={{
            title: DIALOG_COPY.addTitle(
              HOME_COPY.listName(adding.list.questName, adding.list.name),
            ),
            submit: DIALOG_COPY.add,
            saving: DIALOG_COPY.adding,
          }}
          draft={adding.draft}
          today={adding.list.today}
          check={check}
          problem={problem}
          onSave={save}
          onClosed={closed}
        />
      )}
      <NoticeSlot>
        <div ref={noticesRef} tabIndex={-1}>
          <FormStatus>{status}</FormStatus>
          {undo !== undefined && (
            <Button variant="quiet" onClick={undoAdd} disabled={busy}>
              {LISTS_COPY.undo}
            </Button>
          )}
          {!open && problem !== undefined && <Alert>{problem}</Alert>}
        </div>
      </NoticeSlot>
    </>
  );
}

export { ComingDateAdd };
