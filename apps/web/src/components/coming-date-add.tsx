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

// The list and draft passed to the day step.
interface Adding {
  readonly list: DateList;
  readonly draft: DateDraft;
}

// Coming Up adds a date by choosing its text and list, then its day.
// Canceling the day step preserves the draft. Saving closes both dialogs
// and leaves the new date's status and Undo in Coming Up.
function ComingDateAdd({
  lists,
  dates,
}: {
  readonly lists: DateLists;
  readonly dates: readonly ComingDate[];
}): JSX.Element {
  const { run, historyAction, busy, status, problem } = useListChangeAction();
  const [adding, setAdding] = useState<Adding | undefined>();
  const [open, setOpen] = useState<boolean>(false);
  // The entry takes focus back when the day step closes without saving.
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
      const saved = await run(
        {
          questId: list.questId,
          listId: list.id,
          change: { kind: "add", text, day },
        },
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
    [adding, run],
  );
  // The entry handles focus after the day step settles.
  const closed = useCallback((event: Event): void => {
    event.preventDefault();
    settleRef.current?.(savedRef.current);
    settleRef.current = undefined;
  }, []);
  const reverse = useCallback((): void => {
    noticesRef.current?.focus();
    reportAsyncEventFailure(historyAction?.run());
  }, [historyAction]);
  return (
    <>
      <HomeAdd
        words={{ button: COPY.addDate, field: COPY.field, hint: COPY.hint }}
        validate={DATE_EDITOR.validate}
        choices={lists.choices}
        defaultList={lists.defaultList}
        busy={busy}
        onAdd={add}
      >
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
      </HomeAdd>
      <NoticeSlot>
        <div ref={noticesRef} tabIndex={-1}>
          <FormStatus
            actions={
              historyAction !== undefined && (
                <Button variant="secondary" onClick={reverse} disabled={busy}>
                  {LISTS_COPY[historyAction.kind]}
                </Button>
              )
            }
          >
            {status}
          </FormStatus>
          {!open && problem !== undefined && <Alert>{problem}</Alert>}
        </div>
      </NoticeSlot>
    </>
  );
}

export { ComingDateAdd };
