"use client";

import { type JSX, type SyntheticEvent, useCallback } from "react";
import { chosenCalendarDay } from "@/components/date-calendar-focus.ts";
import type { DateDialogPurpose, DateDraft } from "@/components/dated.ts";
import { FormDialog } from "@/components/form-dialog.tsx";
import { ImprintComposer } from "@/components/imprint-composer.tsx";
import type { ImprintDraft, Refuse } from "@/components/imprint-draft.ts";
import { editorFor } from "@/components/list-changes.ts";
import type { LocalDate } from "@/streaks/streaks.ts";
import { DATES_COPY } from "@/ui/copy/dates.ts";

const COPY: typeof DATES_COPY.dialog = DATES_COPY.dialog;

type SaveDate = (
  draft: DateDraft,
  refuse: (problem: string) => void,
) => Promise<void>;

// The dialog's forms are in other forms in React's tree, such as the add
// box's, so their submits stop here instead of reaching them.
function stopSubmit(event: SyntheticEvent): void {
  event.stopPropagation();
}

// The chosen day takes focus when the dialog opens.
function focusChosenDay(event: Event): void {
  const { target } = event;
  if (!(target instanceof HTMLElement)) {
    return;
  }
  const day = chosenCalendarDay(target);
  if (day !== undefined) {
    event.preventDefault();
    day.focus();
  }
}

function unchangedText(text: string): { readonly text: string } {
  return { text };
}

// The modal dialog that adds a date or changes one's day, over the page,
// which neither moves nor grows: its own panel scrolls on a short screen.
// It opens on draft, with the chosen day in focus, and closes on Escape,
// Cancel, its close button or a click beside it, changing nothing. onSave
// saves a draft that check doesn't refuse. It closes the dialog on save
// or supplies a reason to keep the draft open.
// With fixedText, the draft's text shows but can't change, as when a list
// item moves into a Dates list. onClosed places focus once the dialog has
// closed.
function DateDialog({
  open,
  onOpenChange,
  purpose,
  draft,
  fixedText = false,
  today,
  check,
  onSave,
  onClosed,
}: {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly purpose: DateDialogPurpose;
  readonly draft: DateDraft;
  readonly fixedText?: boolean | undefined;
  readonly today: LocalDate;
  // Why a draft is refused before it is saved, if it can be.
  readonly check?: ((draft: DateDraft) => string | undefined) | undefined;
  readonly onSave: SaveDate;
  readonly onClosed?: ((event: Event) => void) | undefined;
}): JSX.Element {
  const save = useCallback(
    async ({ text, day }: ImprintDraft, refuse: Refuse): Promise<boolean> => {
      if (day === undefined) {
        return false;
      }
      const problem = check?.({ text, day });
      if (problem !== undefined) {
        refuse(problem);
        return false;
      }
      let saved = true;
      await onSave({ text, day }, (message): void => {
        saved = false;
        refuse(message);
      });
      return saved;
    },
    [check, onSave],
  );
  let { validate } = editorFor("date");
  if (fixedText === true) {
    validate = unchangedText;
  }
  return (
    <FormDialog
      title={purpose.title}
      closeLabel={COPY.close}
      open={open}
      onOpenChange={onOpenChange}
      trigger={null}
      onOpenAutoFocus={focusChosenDay}
      onCloseAutoFocus={onClosed}
    >
      <div className="date-dialog" onSubmit={stopSubmit}>
        <ImprintComposer
          initial={draft.text}
          field={{ label: COPY.text }}
          date={{
            destination: "date",
            today,
            initialDay: draft.day,
            fixedText,
          }}
          dialog={{
            cancelLabel: COPY.cancel,
            submitLabel: purpose.submit,
            pending: purpose.saving,
          }}
          save={save}
          validate={validate}
        />
      </div>
    </FormDialog>
  );
}

export { DateDialog };
