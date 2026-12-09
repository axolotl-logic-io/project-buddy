"use client";

import { Dialog } from "radix-ui";
import {
  type ChangeEvent,
  type JSX,
  type SubmitEvent,
  type SyntheticEvent,
  useCallback,
  useState,
} from "react";
import { reportAsyncEventFailure } from "@/components/async-event.ts";
import { DateCalendar } from "@/components/date-calendar.tsx";
import { DateLeaf } from "@/components/date-leaf.tsx";
import { dayWords } from "@/components/date-words.ts";
import type { DateDialogPurpose, DateDraft } from "@/components/dated.ts";
import { FormDialog } from "@/components/form-dialog.tsx";
import { editorFor } from "@/components/list-changes.ts";
import { Button } from "@/components/ui/button.tsx";
import { TextField } from "@/components/ui/field.tsx";
import { Alert, FormStatus } from "@/components/ui/form-message.tsx";
import type { LocalDate } from "@/streaks/streaks.ts";
import { DATES_COPY } from "@/ui/copy/dates.ts";

const COPY: typeof DATES_COPY.dialog = DATES_COPY.dialog;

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
  // The calendar's day that takes Tab.
  const day = [
    ...target.querySelectorAll<HTMLButtonElement>(".date-calendar-day"),
  ].find(({ tabIndex }) => tabIndex === 0);
  if (day !== undefined) {
    event.preventDefault();
    day.focus();
  }
}

// The form in the dialog: the Text field, the calendar under its Date
// label, the chosen day as a leaf and in words, then Cancel and the
// purpose's button. A refused draft stays, with the reason.
function DateForm({
  purpose,
  draft,
  fixedText,
  today,
  check,
  problem,
  onSave,
}: {
  readonly purpose: DateDialogPurpose;
  readonly draft: DateDraft;
  readonly fixedText: boolean;
  readonly today: LocalDate;
  readonly check: ((draft: DateDraft) => string | undefined) | undefined;
  readonly problem: string | undefined;
  readonly onSave: (draft: DateDraft) => Promise<boolean>;
}): JSX.Element {
  const [text, setText] = useState<string>(draft.text);
  const [day, setDay] = useState<LocalDate>(draft.day);
  // Why the text was refused, under its field, and why the draft was,
  // under the chosen day.
  const [badText, setBadText] = useState<string | undefined>();
  const [refused, setRefused] = useState<string | undefined>();
  const [saving, setSaving] = useState<boolean>(false);
  const [failed, setFailed] = useState<boolean>(false);
  const write = useCallback((event: ChangeEvent<HTMLInputElement>): void => {
    setText(event.currentTarget.value);
    setBadText(undefined);
    setRefused(undefined);
    setFailed(false);
  }, []);
  const choose = useCallback((chosen: LocalDate): void => {
    setDay(chosen);
    setRefused(undefined);
    setFailed(false);
  }, []);
  const save = useCallback(
    async (event: SubmitEvent<HTMLFormElement>): Promise<void> => {
      event.preventDefault();
      let saved = text;
      if (!fixedText) {
        const checked = editorFor("date").validate(text);
        if ("problem" in checked) {
          setBadText(checked.problem);
          return;
        }
        saved = checked.text;
      }
      const taken = check?.({ text: saved, day });
      if (taken !== undefined) {
        setRefused(taken);
        return;
      }
      setSaving(true);
      setFailed(false);
      const done = await onSave({ text: saved, day });
      setSaving(false);
      setFailed(!done);
    },
    [check, day, fixedText, onSave, text],
  );
  const words = dayWords(day, today);
  let shown = refused;
  if (failed) {
    shown = problem;
  }
  let status = "";
  if (saving) {
    status = purpose.saving;
  }
  let textField = <p className="date-form-text">{text}</p>;
  if (!fixedText) {
    textField = (
      <TextField
        autoComplete="off"
        label={COPY.text}
        name="text"
        value={text}
        onChange={write}
        error={badText}
        maxLength={editorFor("date").maxLength}
      />
    );
  }
  const submitSave = useCallback(
    (event: SubmitEvent<HTMLFormElement>): void => {
      reportAsyncEventFailure(save(event));
    },
    [save],
  );
  return (
    <form className="date-form" onSubmit={submitSave}>
      {textField}
      <DateCalendar
        label={COPY.date}
        chosen={day}
        today={today}
        onChoose={choose}
      />
      <p className="date-form-chosen">
        <DateLeaf words={words} />
        <span className="date-form-chosen-words">
          <strong className="date-form-chosen-name">{words.name}</strong>
          <span>{words.countdown}</span>
        </span>
      </p>
      {shown !== undefined && <Alert>{shown}</Alert>}
      <FormStatus icon="more">{status}</FormStatus>
      <div className="date-form-foot">
        <Dialog.Close asChild={true}>
          <Button variant="secondary">{COPY.cancel}</Button>
        </Dialog.Close>
        <Button aria-busy={saving} disabled={saving} type="submit">
          {purpose.submit}
        </Button>
      </div>
    </form>
  );
}

// The modal dialog that adds a date or changes one's day, over the page,
// which neither moves nor grows: its own panel scrolls on a short screen.
// It opens on draft, with the chosen day in focus, and closes on Escape,
// Cancel, its close button or a click beside it, changing nothing. onSave
// saves a draft that check doesn't refuse, and resolves true once it is
// saved, when the caller closes the dialog; problem is why a save failed.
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
  problem,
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
  readonly problem: string | undefined;
  readonly onSave: (draft: DateDraft) => Promise<boolean>;
  readonly onClosed?: ((event: Event) => void) | undefined;
}): JSX.Element {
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
        <DateForm
          purpose={purpose}
          draft={draft}
          fixedText={fixedText}
          today={today}
          check={check}
          problem={problem}
          onSave={onSave}
        />
      </div>
    </FormDialog>
  );
}

export { DateDialog };
