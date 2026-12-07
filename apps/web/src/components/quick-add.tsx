"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Dialog } from "radix-ui";
import {
  type ChangeEvent,
  type JSX,
  type MouseEvent,
  type ReactNode,
  type SyntheticEvent,
  startTransition,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import { closePanelAround } from "@/components/close-panel-around.ts";
import { DateCalendar } from "@/components/date-calendar.tsx";
import { DateLeaf } from "@/components/date-leaf.tsx";
import { dayWords } from "@/components/date-words.ts";
import { editorFor } from "@/components/list-changes.ts";
import { Button } from "@/components/ui/button.tsx";
import { SelectField, TextAreaField } from "@/components/ui/field.tsx";
import { Alert, FormStatus, Notice } from "@/components/ui/form-message.tsx";
import { FrameCorners } from "@/components/ui/frame-corners.tsx";
import { Icon } from "@/components/ui/icon.tsx";
import { updatingMessage } from "@/errors/action-error.ts";
import {
  checkQuickAddText,
  type QuickAddQuest,
  type QuickAddRequest,
} from "@/lists/quick-add.ts";
import type { LocalDate } from "@/streaks/streaks.ts";
import { DATES_COPY } from "@/ui/copy/dates.ts";
import { QUEST_SHARING_COPY } from "@/ui/copy/quest-members.ts";
import { QUICK_ADD_COPY } from "@/ui/copy/quick-add.ts";

type SaveQuickAdd = (
  request: QuickAddRequest,
) => Promise<
  | { readonly kind: "saved" }
  | { readonly kind: "problem"; readonly text: string }
>;

type QuickAddSaveState =
  | { readonly kind: "idle" }
  | { readonly kind: "pending" | "saved"; readonly status: string }
  | { readonly kind: "refused"; readonly problem: string };

const QUEST_PATH = /^\/quests\/(?<questId>[^/]+)$/u;

// The quest and the list chosen in Quick Add.
function chosenOf(
  quests: readonly QuickAddQuest[],
  questId: string,
  listId: string,
): {
  readonly quest: QuickAddQuest | undefined;
  readonly list: QuickAddQuest["lists"][number] | undefined;
} {
  const quest = quests.find(({ id }) => id === questId);
  return { quest, list: quest?.lists.find(({ id }) => id === listId) };
}

// Whether Add asks for a day next, as the chosen list is a Dates list, or
// "too-long" when the text won't fit a date.
function dayAsked(
  quests: readonly QuickAddQuest[],
  questId: string,
  listId: string,
  text: string,
): boolean | "too-long" {
  const { list } = chosenOf(quests, questId, listId);
  if (list?.type !== "date") {
    return false;
  }
  if ("problem" in editorFor("date").validate(text)) {
    return "too-long";
  }
  return true;
}

// Quick Add's steps: the text and its list, then, for a Dates list, the
// date's day.
type QuickAddStep = "text" | "date";

// The day in the calendar that takes Tab: the chosen one.
function focusChosenDay(within: HTMLElement | null): void {
  const day = [
    ...(within?.querySelectorAll<HTMLButtonElement>(".date-calendar-day") ??
      []),
  ].find(({ tabIndex }) => tabIndex === 0);
  day?.focus();
}

// The quest Quick Add adds to: the quest whose page is open, if it is
// one of the offered quests, or else the newest.
function chosenQuest(
  quests: readonly QuickAddQuest[],
  pathname: string,
): string {
  const { questId } = QUEST_PATH.exec(pathname)?.groups ?? {};
  if (quests.some((quest) => quest.id === questId) && questId !== undefined) {
    return questId;
  }
  return quests[0]?.id ?? "";
}

// The step that asks for a date's day, after its text: the text, the
// calendar on the quest's today, and the chosen day as a leaf and in words.
function QuickAddDateStep({
  text,
  day,
  today,
  onChoose,
}: {
  readonly text: string;
  readonly day: LocalDate;
  readonly today: LocalDate;
  readonly onChoose: (day: LocalDate) => void;
}): JSX.Element {
  const stepRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    focusChosenDay(stepRef.current);
  }, []);
  const words = dayWords(day, today);
  return (
    <div className="date-form" ref={stepRef}>
      <p className="date-form-text">{text}</p>
      <DateCalendar
        label={DATES_COPY.quickAdd.step}
        chosen={day}
        today={today}
        onChoose={onChoose}
      />
      <p className="date-form-chosen">
        <DateLeaf words={words} />
        <span className="date-form-chosen-words">
          <strong className="date-form-chosen-name">{words.name}</strong>
          <span>{words.countdown}</span>
        </span>
      </p>
    </div>
  );
}

// Whether a task is added checked off, as done already, which only a task
// list offers.
function QuickAddCheckedOff({
  checked,
  onChange,
}: {
  readonly checked: boolean;
  readonly onChange: (event: ChangeEvent<HTMLInputElement>) => void;
}): JSX.Element {
  const hintId = useId();
  return (
    <div className="quick-add-checked-off">
      <label className="quick-add-checked-off-label">
        <input
          aria-describedby={hintId}
          checked={checked}
          name="checkedOff"
          onChange={onChange}
          type="checkbox"
        />
        <span>{QUICK_ADD_COPY.checkedOffLabel}</span>
      </label>
      <p className="quick-add-checked-off-hint" id={hintId}>
        {QUICK_ADD_COPY.checkedOffHint}
      </p>
    </div>
  );
}

// Add's label and Adding…, with its busy mark, in one cell: the button
// shows the one that fits its aria-busy, and keeps one width as it saves so
// nothing in it or beside it moves.
function AddLabel(): JSX.Element {
  return (
    <span className="quick-add-label">
      <span className="quick-add-label-idle">{QUICK_ADD_COPY.save}</span>
      <span className="quick-add-label-busy">{QUICK_ADD_COPY.saving}</span>
    </span>
  );
}

// The foot of Quick Add's form: a step's buttons, then the status that says
// where the last text went, beside them. Both steps share it, so the status
// region stays mounted, and announces, when Add date returns to the text.
// The status takes the room beside the buttons and never moves them.
function QuickAddFoot({
  status,
  children,
}: {
  readonly status: string | undefined;
  readonly children: ReactNode;
}): JSX.Element {
  return (
    <div className="quick-add-foot">
      <div className="quick-add-actions">{children}</div>
      <FormStatus>{status}</FormStatus>
    </div>
  );
}

// The text to add and the list to add it to, in a quest Quick Add offers.
// Into a Dates list, Add moves on to the Date step, which asks for its day.
// Into a task list, the task can be added checked off.
// Saving shows where the text went beside the button and clears the text
// at once; a refusal brings the text back, unless a new one has been
// started, and says why.
function QuickAddForm({
  quests,
  questId,
  saveAction,
}: {
  readonly quests: readonly QuickAddQuest[];
  readonly questId: string;
  readonly saveAction: SaveQuickAdd;
}): JSX.Element {
  const [chosenId, setChosenId] = useState(questId);
  const [listId, setListId] = useState(
    () => quests.find((quest) => quest.id === questId)?.lists[0]?.id ?? "",
  );
  const { quest: chosen, list: chosenList } = chosenOf(
    quests,
    chosenId,
    listId,
  );
  const lists = chosen?.lists ?? [];
  // Kept as the list changes, like the quest and list, and sent only into
  // a task list.
  const [checkedOff, setCheckedOff] = useState<boolean>(false);
  const addsCheckedOff = checkedOff && chosenList?.type === "task";
  const [text, setText] = useState("");
  const [textProblem, setTextProblem] = useState<string | undefined>();
  const [saving, setSaving] = useState<QuickAddSaveState>({ kind: "idle" });
  const [step, setStep] = useState<QuickAddStep>("text");
  // The day chosen in the Date step, or undefined for the quest's today.
  const [day, setDay] = useState<LocalDate | undefined>();
  const textRef = useRef<HTMLTextAreaElement>(null);
  const busy = saving.kind === "pending";
  const chooseQuest = useCallback(
    (event: ChangeEvent<HTMLSelectElement>): void => {
      const id = event.target.value;
      setChosenId(id);
      setListId(quests.find((each) => each.id === id)?.lists[0]?.id ?? "");
    },
    [quests],
  );
  const chooseList = useCallback(
    (event: ChangeEvent<HTMLSelectElement>): void => {
      setListId(event.target.value);
    },
    [],
  );
  const changeCheckedOff = useCallback(
    (event: ChangeEvent<HTMLInputElement>): void => {
      setCheckedOff(event.target.checked);
    },
    [],
  );
  const changeText = useCallback(
    (event: ChangeEvent<HTMLTextAreaElement>): void => {
      setText(event.target.value);
    },
    [],
  );
  // Leaving the Date step, by Back or by Add date, focuses the text, as
  // the button that left it is gone.
  const leftRef = useRef<boolean>(false);
  useEffect(() => {
    if (!leftRef.current) {
      return;
    }
    leftRef.current = false;
    textRef.current?.focus();
  });
  const chooseDay = useCallback((chosenDay: LocalDate): void => {
    setDay(chosenDay);
  }, []);
  const back = useCallback((): void => {
    leftRef.current = true;
    setStep("text");
  }, []);
  const send = useCallback(
    (added: string, chosenDay: LocalDate | undefined): void => {
      const { quest, list } = chosenOf(quests, chosenId, listId);
      let savedTo = QUICK_ADD_COPY.savedToList;
      if (addsCheckedOff) {
        savedTo = QUICK_ADD_COPY.savedCheckedOff;
      }
      const status = savedTo(quest?.name ?? "", list?.name ?? "");
      setText("");
      setDay(undefined);
      if (chosenDay !== undefined) {
        leftRef.current = true;
        setStep("text");
      }
      setSaving({ kind: "pending", status });
      startTransition(async () => {
        let result: Awaited<ReturnType<SaveQuickAdd>>;
        try {
          let request: QuickAddRequest = {
            questId: chosenId,
            listId,
            text: added,
          };
          if (chosenDay !== undefined) {
            request = { ...request, day: chosenDay };
          }
          if (addsCheckedOff) {
            request = { ...request, checkedOff: true };
          }
          result = await saveAction(request);
        } catch (error) {
          result = {
            kind: "problem",
            text: updatingMessage(error) ?? QUICK_ADD_COPY.failed,
          };
        }
        const settled = result;
        startTransition(() => {
          if (settled.kind === "saved") {
            setSaving({ kind: "saved", status });
          } else {
            setSaving({ kind: "refused", problem: settled.text });
            setText((typed) => {
              if (typed === "") {
                return added;
              }
              return typed;
            });
          }
        });
      });
    },
    [addsCheckedOff, chosenId, listId, quests, saveAction],
  );
  const save = useCallback(
    (event: SyntheticEvent<HTMLFormElement>): void => {
      event.preventDefault();
      if (busy) {
        return;
      }
      textRef.current?.focus();
      const checked = checkQuickAddText(text);
      if ("problem" in checked) {
        setTextProblem(QUICK_ADD_COPY.problem(checked.problem));
        return;
      }
      const asked = dayAsked(quests, chosenId, listId, text);
      if (asked === "too-long") {
        setTextProblem(QUICK_ADD_COPY.tooLongForList);
        return;
      }
      setTextProblem(undefined);
      if (asked === true) {
        setStep("date");
        return;
      }
      send(text, undefined);
    },
    [busy, chosenId, listId, quests, send, text],
  );
  const saveDate = useCallback(
    (event: SyntheticEvent<HTMLFormElement>): void => {
      event.preventDefault();
      const { quest } = chosenOf(quests, chosenId, listId);
      if (!busy) {
        send(text, day ?? quest?.today);
      }
    },
    [busy, chosenId, day, listId, quests, send, text],
  );
  let status: string | undefined;
  if (saving.kind === "pending" || saving.kind === "saved") {
    ({ status } = saving);
  }
  let onSubmit = save;
  let content = (
    <>
      <SelectField
        label={QUICK_ADD_COPY.questLabel}
        name="questId"
        onChange={chooseQuest}
        value={chosenId}
      >
        {quests.map((each) => (
          <option key={each.id} value={each.id}>
            {QUEST_SHARING_COPY.option(each.name, each.sharing)}
          </option>
        ))}
      </SelectField>
      <SelectField
        label={QUICK_ADD_COPY.listLabel}
        name="listId"
        value={listId}
        onChange={chooseList}
      >
        {lists.map(({ id, name }) => (
          <option key={id} value={id}>
            {name}
          </option>
        ))}
      </SelectField>
      <TextAreaField
        error={textProblem}
        hint={QUICK_ADD_COPY.textHint}
        label={QUICK_ADD_COPY.textLabel}
        name="text"
        onChange={changeText}
        ref={textRef}
        rows={4}
        value={text}
      />
      {chosenList?.type === "task" && (
        <QuickAddCheckedOff checked={checkedOff} onChange={changeCheckedOff} />
      )}
    </>
  );
  // Each button has its own key. Unkeyed, Back's button would become Add
  // as its click returns to the text, and the click would then submit.
  let actions = (
    <Button
      aria-busy={busy}
      className="quick-add-steady"
      disabled={busy}
      key="add"
      type="submit"
    >
      <AddLabel />
    </Button>
  );
  if (step === "date" && chosen !== undefined) {
    onSubmit = saveDate;
    content = (
      <QuickAddDateStep
        text={text}
        day={day ?? chosen.today}
        today={chosen.today}
        onChoose={chooseDay}
      />
    );
    actions = (
      <>
        <Button key="back" variant="secondary" onClick={back}>
          {DATES_COPY.quickAdd.back}
        </Button>
        <Button aria-busy={busy} disabled={busy} key="add-date" type="submit">
          {DATES_COPY.dialog.add}
        </Button>
      </>
    );
  }
  return (
    <>
      <form
        className="flex flex-col gap-3"
        noValidate={true}
        onSubmit={onSubmit}
      >
        {content}
        <QuickAddFoot status={status}>{actions}</QuickAddFoot>
      </form>
      {saving.kind === "refused" && <Alert>{saving.problem}</Alert>}
    </>
  );
}

// The site panel's Quick Add item and its dialog. Choosing the item loads the
// user's Active quests while the item shows it is busy, then closes the
// panel's drawer and opens a modal dialog, whole, with a choice of those
// quests and the text to add. Saving clears the text and keeps the quest
// chosen, ready for the next one. Closing the dialog returns focus to the
// panel's button, or to Quick Add in a docked panel. Saving makes no model
// request.
function QuickAdd({
  loadAction,
  saveAction,
}: {
  readonly loadAction: () => Promise<readonly QuickAddQuest[]>;
  readonly saveAction: SaveQuickAdd;
}): JSX.Element {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState<boolean>(false);
  const [quests, setQuests] = useState<readonly QuickAddQuest[] | undefined>();
  const [questId, setQuestId] = useState("");
  const [failure, setFailure] = useState<string | undefined>();
  const returnFocusRef = useRef<HTMLElement | null>(null);
  const introId = useId();

  const openDialog = useCallback(
    (event: MouseEvent<HTMLButtonElement>): void => {
      if (loading) {
        return;
      }
      const item = event.currentTarget;
      function show(
        offered: readonly QuickAddQuest[] | undefined,
        problem: string | undefined,
      ): void {
        setLoading(false);
        // Closing the drawer while the quests load leaves Quick Add shut.
        const drawer = item.closest("dialog");
        if (drawer !== null && !drawer.open) {
          return;
        }
        // Closing the site panel's drawer gives focus back to its button,
        // where closing this dialog returns it. A docked panel stays open,
        // and focus returns to Quick Add, which a click doesn't focus in
        // Safari.
        returnFocusRef.current = item;
        if (closePanelAround(item)) {
          const { activeElement } = document;
          if (activeElement instanceof HTMLElement) {
            returnFocusRef.current = activeElement;
          }
        }
        setQuests(offered);
        if (offered !== undefined) {
          setQuestId(chosenQuest(offered, pathname));
        }
        setFailure(problem);
        setOpen(true);
      }
      setLoading(true);
      loadAction()
        .then((offered) => {
          show(offered, undefined);
        })
        .catch((error: unknown) => {
          show(undefined, updatingMessage(error) ?? QUICK_ADD_COPY.failed);
        });
    },
    [loadAction, loading, pathname],
  );
  const restoreFocus = useCallback((event: Event): void => {
    event.preventDefault();
    returnFocusRef.current?.focus();
  }, []);
  const closeDialog = useCallback((): void => {
    setOpen(false);
  }, []);

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Button
        aria-busy={loading}
        className="w-full justify-start"
        onClick={openDialog}
      >
        <Icon name="plus" />
        {QUICK_ADD_COPY.panelItem}
      </Button>
      <Dialog.Portal>
        <Dialog.Overlay className="dialog-overlay" />
        <Dialog.Content
          aria-describedby={introId}
          className="dialog-panel"
          onCloseAutoFocus={restoreFocus}
        >
          <FrameCorners />
          <div className="flex items-center justify-between gap-3">
            <Dialog.Title className="section-heading">
              {QUICK_ADD_COPY.heading}
            </Dialog.Title>
            <Dialog.Close asChild={true}>
              <Button
                aria-label={QUICK_ADD_COPY.close}
                className="min-w-(--target-size)"
                variant="secondary"
              >
                <Icon name="close" />
              </Button>
            </Dialog.Close>
          </div>
          <p className="text-muted" id={introId}>
            {QUICK_ADD_COPY.intro}
          </p>
          {quests?.length === 0 && (
            <Notice>
              {QUICK_ADD_COPY.noQuests}{" "}
              <Link href="/quests" onClick={closeDialog}>
                {QUICK_ADD_COPY.noQuestsLink}
              </Link>
            </Notice>
          )}
          {quests !== undefined && quests.length > 0 && (
            <QuickAddForm
              questId={questId}
              quests={quests}
              saveAction={saveAction}
            />
          )}
          {failure !== undefined && <Alert>{failure}</Alert>}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export { QuickAdd };
