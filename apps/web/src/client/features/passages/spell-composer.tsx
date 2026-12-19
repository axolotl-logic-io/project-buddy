"use client";

import {
  type ChangeEvent,
  type ComponentProps,
  type JSX,
  type ReactNode,
  type RefObject,
  type SubmitEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { CadenceMenu } from "@/client/features/passages/cadence-menu.tsx";
import { DateCalendar } from "@/client/features/passages/date-calendar.tsx";
import { chosenCalendarDay } from "@/client/features/passages/date-calendar-focus.ts";
import { editorFor } from "@/client/features/passages/passage-changes.ts";
import { reportAsyncEventFailure } from "@/client/shared/async-event.ts";
import { FormDialog } from "@/client/shared/form-dialog.tsx";
import type { Refuse, SpellDraft } from "@/client/shared/spell-draft.ts";
import { Button } from "@/client/shared/ui/button.tsx";
import {
  DialogActions,
  DialogCancel,
} from "@/client/shared/ui/dialog-actions.tsx";
import { TextAreaField, TextField } from "@/client/shared/ui/field.tsx";
import type { Cadence, LocalDate } from "@/shared/domain/streaks/streaks.ts";
import { DATES_COPY } from "@/shared/presentation/copy/dates.ts";
import { DateLeaf } from "@/shared/presentation/dates/date-leaf.tsx";
import { dayWords } from "@/shared/presentation/dates/date-words.ts";
import type { EditorOptions } from "@/shared/presentation/ui/editable-list-contract.ts";
import { Alert, FormStatus } from "@/shared/presentation/ui/form-message.tsx";

const DATE_COPY: typeof DATES_COPY.dialog = DATES_COPY.dialog;

interface DateStep {
  readonly destination: string;
  readonly today: LocalDate;
  readonly title?: string;
  readonly initialDay?: LocalDate;
  readonly fixedText?: boolean | undefined;
}

interface ComposerDialog {
  readonly modal?: Pick<
    ComponentProps<typeof FormDialog>,
    "title" | "closeLabel" | "trigger" | "onCloseAutoFocus"
  > & { readonly initiallyOpen?: boolean };
  readonly cancelLabel: string;
  readonly submitLabel: string;
  readonly pending?: string;
}

interface ComposerProps {
  readonly field: Pick<
    ComponentProps<typeof TextField>,
    "label" | "hint" | "placeholder" | "maxLength"
  >;
  readonly initial?: string;
  readonly multiline?: boolean;
  readonly validate: EditorOptions["validate"];
  readonly save: (draft: SpellDraft, refuse: Refuse) => Promise<boolean>;
  readonly defaultCadence?: Cadence | undefined;
  readonly offerCadence?: boolean;
  readonly date?: DateStep | undefined;
  readonly blocked?: boolean;
  readonly before?: ReactNode;
  readonly after?: ReactNode;
}

type SpellComposerProps = ComposerProps &
  (
    | { readonly dialog: ComposerDialog; readonly repeat?: undefined }
    | {
        readonly dialog?: undefined;
        readonly repeat: { readonly save: string; readonly saving: string };
      }
  );

function SpellCalendar({
  date,
  chosen,
  textProps,
  canEditText,
  inputRef,
  calendarRef,
  choose,
}: {
  readonly date: DateStep;
  readonly chosen: LocalDate;
  readonly textProps: ComponentProps<typeof TextField> & {
    readonly value: string;
  };
  readonly canEditText: boolean;
  readonly inputRef: RefObject<HTMLInputElement | null>;
  readonly calendarRef: RefObject<HTMLDivElement | null>;
  readonly choose: (day: LocalDate) => void;
}): JSX.Element {
  const words = dayWords(chosen, date.today);
  let dateText = (
    <p className="wrap-anywhere font-semibold">{textProps.value}</p>
  );
  if (canEditText) {
    dateText = (
      <TextField
        {...textProps}
        label={DATE_COPY.text}
        hint={undefined}
        maxLength={editorFor("date").maxLength}
        ref={inputRef}
      />
    );
  }
  return (
    <div className="grid min-w-0 gap-3" ref={calendarRef}>
      {dateText}
      <DateCalendar
        label={DATE_COPY.date}
        chosen={chosen}
        today={date.today}
        onChoose={choose}
      />
      <p className="flex min-w-0 items-center gap-3 text-muted text-sm">
        <DateLeaf words={words} />
        <span className="grid min-w-0">
          <strong className="text-foreground">{words.name}</strong>
          <span>{words.countdown}</span>
        </span>
      </p>
    </div>
  );
}

function RepeatSpellForm({
  busy,
  inCalendar,
  back,
  repeat,
  send,
  body,
  problem,
}: {
  readonly busy: boolean;
  readonly inCalendar: boolean;
  readonly back: () => void;
  readonly repeat: { readonly save: string; readonly saving: string };
  readonly send: (event: SubmitEvent<HTMLFormElement>) => void;
  readonly body: ReactNode;
  readonly problem: string | undefined;
}): JSX.Element {
  let actions = (
    <Button
      busy={busy}
      className="grid grid-cols-quick-add-action before:col-start-1 before:row-start-1"
      disabled={busy}
      key="add"
      type="submit"
    >
      <span
        aria-hidden={busy}
        className="col-span-2 col-start-1 row-start-1 aria-hidden:invisible"
      >
        {repeat.save}
      </span>
      <span
        aria-hidden={!busy}
        className="col-start-2 row-start-1 aria-hidden:invisible"
      >
        {repeat.saving}
      </span>
    </Button>
  );
  if (inCalendar) {
    actions = (
      <>
        <Button key="back" variant="secondary" onClick={back}>
          {DATES_COPY.quickAdd.back}
        </Button>
        <Button busy={busy} disabled={busy} key="add-date" type="submit">
          {DATE_COPY.add}
        </Button>
      </>
    );
  }
  return (
    <>
      <form className="flex flex-col gap-3" noValidate={true} onSubmit={send}>
        {body}
        <div className="flex flex-wrap gap-2">{actions}</div>
      </form>
      {problem !== undefined && <Alert>{problem}</Alert>}
    </>
  );
}

function ComposerDialogForm({
  dialog,
  calendarTitle,
  busy,
  saving,
  open,
  send,
  body,
  problem,
  changeOpen,
  opened,
  reset,
}: {
  readonly dialog: ComposerDialog;
  readonly calendarTitle: string | false | undefined;
  readonly busy: boolean;
  readonly saving: boolean;
  readonly open: boolean;
  readonly send: (event: SubmitEvent<HTMLFormElement>) => void;
  readonly body: ReactNode;
  readonly problem: string | undefined;
  readonly changeOpen: (next: boolean) => void;
  readonly opened: () => boolean | HTMLElement | null | undefined;
  readonly reset: () => boolean | HTMLElement | null | undefined;
}): JSX.Element {
  let { submitLabel, pending, cancelLabel } = dialog;
  const { modal } = dialog;
  let title = modal?.title;
  let closeLabel = modal?.closeLabel;
  if (typeof calendarTitle === "string") {
    title = calendarTitle;
    ({
      close: closeLabel,
      cancel: cancelLabel,
      add: submitLabel,
      adding: pending,
    } = DATE_COPY);
  }
  const form = (
    <form className="grid min-w-0 gap-3" noValidate={true} onSubmit={send}>
      {body}
      {problem !== undefined && <Alert>{problem}</Alert>}
      {pending !== undefined && (
        <FormStatus icon="more">{saving === true && pending}</FormStatus>
      )}
      <DialogActions>
        <DialogCancel disabled={saving}>{cancelLabel}</DialogCancel>
        <Button busy={busy} disabled={busy} type="submit">
          {submitLabel}
        </Button>
      </DialogActions>
    </form>
  );
  if (modal === undefined) {
    return form;
  }
  return (
    <FormDialog
      title={title ?? modal.title}
      closeLabel={closeLabel ?? modal.closeLabel}
      closeDisabled={saving}
      trigger={modal.trigger}
      open={open}
      onOpenChange={changeOpen}
      onOpenAutoFocus={opened}
      onCloseAutoFocus={reset}
    >
      {form}
    </FormDialog>
  );
}

function SpellTextField({
  multiline,
  inputRef,
  areaRef,
  textProps,
}: {
  readonly multiline: boolean | undefined;
  readonly inputRef: RefObject<HTMLInputElement | null>;
  readonly areaRef: RefObject<HTMLTextAreaElement | null>;
  readonly textProps: ComposerProps["field"] & {
    readonly autoComplete: string;
    readonly name: string;
    readonly value: string;
    readonly onChange: (
      event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
    ) => void;
    readonly error: string | undefined;
    readonly readOnly: boolean;
  };
}): JSX.Element {
  if (multiline === true) {
    return <TextAreaField {...textProps} ref={areaRef} rows={4} />;
  }
  return <TextField {...textProps} ref={inputRef} />;
}

// Enter text, choose a day when the destination is a Dates scroll, and save
// through the caller. A dialog closes on save. Quick Add clears the entry
// immediately while keeping its destination controls available.
function SpellComposer({
  field,
  initial = "",
  multiline,
  validate,
  save,
  defaultCadence,
  offerCadence,
  date,
  blocked = false,
  before,
  after,
  dialog,
  repeat,
}: SpellComposerProps): JSX.Element {
  const [open, setOpen] = useState(dialog?.modal?.initiallyOpen ?? false);
  const [text, setText] = useState(initial);
  const [invalid, setInvalid] = useState<string | undefined>(undefined);
  const [problem, setProblem] = useState<string | undefined>(undefined);
  const [cadence, setCadence] = useState(defaultCadence);
  const [dateDraft, setDateDraft] = useState<string | undefined>(undefined);
  const [day, setDay] = useState<
    | {
        readonly destination: string;
        readonly value: LocalDate;
      }
    | undefined
  >(undefined);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef<boolean>(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const areaRef = useRef<HTMLTextAreaElement>(null);
  const calendarRef = useRef<HTMLDivElement>(null);
  const backFocusRef = useRef<boolean>(false);
  const inCalendar =
    date !== undefined &&
    (dateDraft !== undefined || date.initialDay !== undefined);
  const destination = date?.destination;
  const busy = blocked === true || saving;

  const focusText = useCallback((): void => {
    (inputRef.current ?? areaRef.current)?.focus();
  }, []);
  useEffect(() => {
    if (inCalendar && calendarRef.current !== null) {
      chosenCalendarDay(calendarRef.current)?.focus();
    } else if (backFocusRef.current) {
      backFocusRef.current = false;
      focusText();
    }
  }, [focusText, inCalendar]);

  function write(
    event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
  ): void {
    setText(event.currentTarget.value);
    setInvalid(undefined);
    setProblem(undefined);
  }
  const back = useCallback((): void => {
    if (dateDraft !== undefined) {
      setText(dateDraft);
    }
    setDateDraft(undefined);
    setProblem(undefined);
    setInvalid(undefined);
    backFocusRef.current = true;
  }, [dateDraft]);
  const changeOpen = useCallback(
    (next: boolean): void => {
      if (savingRef.current) {
        return;
      }
      if (!next && inCalendar) {
        back();
        return;
      }
      setOpen(next);
    },
    [back, inCalendar],
  );
  const closeFocus = dialog?.modal?.onCloseAutoFocus;
  const reset = useCallback((): boolean | HTMLElement => {
    setText(initial);
    setInvalid(undefined);
    setProblem(undefined);
    setCadence(defaultCadence);
    setDateDraft(undefined);
    setDay(undefined);
    return closeFocus?.() ?? true;
  }, [closeFocus, defaultCadence, initial]);
  const opened = useCallback((): boolean => {
    focusText();
    if (initial !== "") {
      (inputRef.current ?? areaRef.current)?.select();
    }
    return false;
  }, [focusText, initial]);
  const choose = useCallback(
    (value: LocalDate): void => {
      if (destination !== undefined) {
        setDay({ destination, value });
        setProblem(undefined);
      }
    },
    [destination],
  );
  const matchingDay = day?.destination === destination && day?.value;
  let chosen = date?.initialDay ?? date?.today;
  if (typeof matchingDay === "string") {
    chosen = matchingDay;
  }
  const hasDate = date !== undefined;
  const ownsDialog = dialog?.modal !== undefined;
  const repeats = dialog === undefined;
  const send = useCallback(
    (event: SubmitEvent<HTMLFormElement>): void => {
      event.preventDefault();
      if (busy === true || savingRef.current) {
        return;
      }
      const checked = validate(text);
      if ("problem" in checked) {
        setInvalid(checked.problem);
        focusText();
        return;
      }
      setInvalid(undefined);
      setProblem(undefined);
      if (!inCalendar && hasDate) {
        setDateDraft(text);
        setText(checked.text);
        return;
      }

      savingRef.current = true;
      setSaving(true);
      if (repeats) {
        if (inCalendar) {
          backFocusRef.current = true;
          setDateDraft(undefined);
        } else {
          focusText();
        }
        setText("");
      }
      function finish(saved: boolean): void {
        if (saved) {
          if (repeats) {
            setDay(undefined);
          }
          if (ownsDialog) {
            setOpen(false);
          }
        } else if (repeats) {
          setText((newer) => newer || text);
        } else if (!inCalendar) {
          focusText();
        }
      }
      function settle(): void {
        savingRef.current = false;
        setSaving(false);
      }
      const draft = { text: checked.text, day: chosen, cadence };
      reportAsyncEventFailure(
        Promise.resolve()
          .then(() => save(draft, setProblem))
          .then(finish)
          .finally(settle),
      );
    },
    [
      busy,
      cadence,
      chosen,
      focusText,
      hasDate,
      inCalendar,
      ownsDialog,
      repeats,
      save,
      text,
      validate,
    ],
  );

  const textProps = {
    ...field,
    autoComplete: "off",
    name: "text",
    value: text,
    onChange: write,
    error: invalid,
    readOnly: dialog !== undefined && busy,
  };
  let body = (
    <>
      {before}
      <SpellTextField
        multiline={multiline}
        inputRef={inputRef}
        areaRef={areaRef}
        textProps={textProps}
      />
      {after}
      {offerCadence === true && (
        <CadenceMenu
          cadence={cadence}
          onChange={setCadence}
          inputRef={inputRef}
          disabled={busy}
          portal={true}
          startAligned={true}
        />
      )}
    </>
  );
  if (chosen !== undefined && inCalendar) {
    body = (
      <SpellCalendar
        date={date}
        chosen={chosen}
        textProps={textProps}
        canEditText={dialog !== undefined && date.fixedText !== true}
        inputRef={inputRef}
        calendarRef={calendarRef}
        choose={choose}
      />
    );
  }
  if (dialog === undefined) {
    return (
      <RepeatSpellForm
        busy={busy}
        inCalendar={inCalendar}
        back={back}
        repeat={repeat}
        send={send}
        body={body}
        problem={problem}
      />
    );
  }

  return (
    <ComposerDialogForm
      dialog={dialog}
      calendarTitle={inCalendar && date.title}
      busy={busy}
      saving={saving}
      open={open}
      send={send}
      body={body}
      problem={problem}
      changeOpen={changeOpen}
      opened={opened}
      reset={reset}
    />
  );
}

export { SpellComposer };
