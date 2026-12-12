"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  type ChangeEvent,
  type JSX,
  type MouseEvent,
  type ReactNode,
  type SyntheticEvent,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import { closePanelAround } from "@/components/close-panel-around.ts";
import { chosenCalendarDay } from "@/components/date-calendar-focus.ts";
import { DateFields } from "@/components/date-fields.tsx";
import { FormDialog } from "@/components/form-dialog.tsx";
import { editorFor } from "@/components/list-changes.ts";
import { Button } from "@/components/ui/button.tsx";
import { SelectField, TextAreaField } from "@/components/ui/field.tsx";
import { Alert, FormStatus, Notice } from "@/components/ui/form-message.tsx";
import { Icon } from "@/components/ui/icon.tsx";
import { useQuestAction } from "@/components/use-quest-action.ts";
import { updatingMessage } from "@/errors/action-error.ts";
import {
  checkQuickAddText,
  type QuickAddQuest,
  type QuickAddRequest,
} from "@/lists/quick-add.ts";
import type { LocalDate } from "@/streaks/streaks.ts";
import { DATES_COPY } from "@/ui/copy/dates.ts";
import { LISTS_COPY } from "@/ui/copy/lists.ts";
import { QUEST_SHARING_COPY } from "@/ui/copy/quest-members.ts";
import { QUICK_ADD_COPY } from "@/ui/copy/quick-add.ts";

type SaveQuickAdd = (
  request: QuickAddRequest,
) => Promise<
  | { readonly kind: "saved" }
  | { readonly kind: "problem"; readonly text: string }
>;

const QUEST_PATH = /^\/quests\/(?<questId>[^/]+)$/u;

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
    const step = stepRef.current;
    if (step !== null) {
      chosenCalendarDay(step)?.focus();
    }
  }, []);
  return (
    <div className="grid min-w-0 gap-3" ref={stepRef}>
      <DateFields
        text={text}
        label={DATES_COPY.quickAdd.step}
        day={day}
        today={today}
        onChoose={onChoose}
      />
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
    <div className="flex flex-col gap-1">
      <label className="flex min-h-(--target-size) cursor-pointer items-center gap-2">
        <input
          aria-describedby={hintId}
          checked={checked}
          className="m-0 size-6 shrink-0 cursor-pointer accent-accent"
          name="checkedOff"
          onChange={onChange}
          type="checkbox"
        />
        <span>{QUICK_ADD_COPY.checkedOffLabel}</span>
      </label>
      <p className="text-muted text-sm" id={hintId}>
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
    <span className="grid justify-items-center">
      <span className="col-start-1 row-start-1 group-aria-busy/quick-add:invisible">
        {QUICK_ADD_COPY.save}
      </span>
      <span className="invisible col-start-1 row-start-1 inline-flex items-center gap-2 before:size-4 before:shrink-0 before:rounded-full before:border-2 before:border-current before:border-t-transparent group-aria-busy/quick-add:visible">
        {QUICK_ADD_COPY.saving}
      </span>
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
    <div className="flex min-w-0 items-start gap-x-4 [&>.status-box]:flex-1">
      <div className="flex shrink-0 flex-wrap gap-2">{children}</div>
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
  const chosen = useMemo(
    () => quests.find(({ id }) => id === chosenId),
    [quests, chosenId],
  );
  const chosenList = useMemo(
    () => chosen?.lists.find(({ id }) => id === listId),
    [chosen, listId],
  );
  const questName = chosen?.name ?? "";
  const listName = chosenList?.name ?? "";
  const today = chosen?.today;
  const listType = chosenList?.type;
  // Kept as the list changes, like the quest and list, and sent only into
  // a task list.
  const [checkedOff, setCheckedOff] = useState<boolean>(false);
  const addsCheckedOff = checkedOff && chosenList?.type === "task";
  const [text, setText] = useState("");
  const [textProblem, setTextProblem] = useState<string | undefined>();
  const {
    start,
    busy,
    status: actionStatus,
    problem,
  } = useQuestAction(saveAction, QUICK_ADD_COPY.failed);
  // A Date step is open only when it has a quest day for the calendar.
  const [dateToday, setDateToday] = useState<LocalDate | undefined>();
  // The day chosen in the Date step, or undefined for the quest's today.
  const [day, setDay] = useState<LocalDate | undefined>();
  const textRef = useRef<HTMLTextAreaElement>(null);
  const chooseQuest = useCallback(
    (id: string): void => {
      setChosenId(id);
      setListId(quests.find((each) => each.id === id)?.lists[0]?.id ?? "");
    },
    [quests],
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
  const back = useCallback((): void => {
    leftRef.current = true;
    setDateToday(undefined);
  }, []);
  const send = useCallback(
    (added: string, chosenDay: LocalDate | undefined): void => {
      let savedTo = QUICK_ADD_COPY.savedToList;
      if (addsCheckedOff) {
        savedTo = QUICK_ADD_COPY.savedCheckedOff;
      }
      const submittedStatus = savedTo(questName, listName);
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
      setText("");
      setDay(undefined);
      if (chosenDay !== undefined) {
        back();
      }
      start(request, {
        status: submittedStatus,
        refused: (): void => {
          setText((typed) => {
            if (typed === "") {
              return added;
            }
            return typed;
          });
        },
      });
    },
    [addsCheckedOff, back, chosenId, listId, listName, questName, start],
  );
  const save = useCallback(
    (event: SyntheticEvent<HTMLFormElement>): void => {
      event.preventDefault();
      if (busy) {
        return;
      }
      if (dateToday !== undefined) {
        send(text, day ?? dateToday);
        return;
      }
      textRef.current?.focus();
      const checked = checkQuickAddText(text);
      if ("problem" in checked) {
        setTextProblem(QUICK_ADD_COPY.problem(checked.problem));
        return;
      }
      if (listType === "date" && today !== undefined) {
        if ("problem" in editorFor("date").validate(text)) {
          setTextProblem(QUICK_ADD_COPY.tooLongForList);
          return;
        }
        setTextProblem(undefined);
        setDateToday(today);
        return;
      }
      setTextProblem(undefined);
      send(text, undefined);
    },
    [busy, dateToday, day, listType, send, text, today],
  );
  let content = (
    <>
      <SelectField
        label={QUICK_ADD_COPY.questLabel}
        name="questId"
        onValueChange={chooseQuest}
        value={chosenId}
        options={quests.map((each) => ({
          value: each.id,
          label: QUEST_SHARING_COPY.option(each.name, each.sharing),
        }))}
      />
      <SelectField
        label={QUICK_ADD_COPY.listLabel}
        name="listId"
        value={listId}
        onValueChange={setListId}
        options={(chosen?.lists ?? []).map(({ id, name, type }) => ({
          value: id,
          label: name,
          description: LISTS_COPY.types[type],
        }))}
      />
      <TextAreaField
        error={textProblem}
        hint={QUICK_ADD_COPY.textHint}
        label={QUICK_ADD_COPY.textLabel(chosenList?.type)}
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
      className="group/quick-add aria-busy:before:content-none"
      disabled={busy}
      key="add"
      type="submit"
    >
      <AddLabel />
    </Button>
  );
  if (dateToday !== undefined) {
    content = (
      <QuickAddDateStep
        text={text}
        day={day ?? dateToday}
        today={dateToday}
        onChoose={setDay}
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
      <form className="flex flex-col gap-3" noValidate={true} onSubmit={save}>
        {content}
        <QuickAddFoot status={actionStatus}>{actions}</QuickAddFoot>
      </form>
      {problem !== undefined && <Alert>{problem}</Alert>}
    </>
  );
}

type QuickAddReply =
  | {
      readonly kind: "ready";
      readonly quests: readonly QuickAddQuest[];
      readonly questId: string;
    }
  | { readonly kind: "failed"; readonly message: string };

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
  const [state, setState] = useState<
    "closed" | "loading" | (QuickAddReply & { readonly open: boolean })
  >("closed");
  const loading = state === "loading";
  const returnFocusRef = useRef<HTMLElement | null>(null);
  const introId = useId();

  const openDialog = useCallback(
    (event: MouseEvent<HTMLButtonElement>): void => {
      if (loading) {
        return;
      }
      const item = event.currentTarget;
      const drawer = item.closest("dialog");
      function show(result: QuickAddReply): void {
        // Closing the drawer while the quests load leaves Quick Add shut.
        if (drawer !== null && !drawer.open) {
          setState("closed");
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
        setState({ ...result, open: true });
      }
      setState("loading");
      loadAction()
        .then((quests) => {
          show({
            kind: "ready",
            quests,
            questId: chosenQuest(quests, pathname),
          });
        })
        .catch((error: unknown) => {
          show({
            kind: "failed",
            message: updatingMessage(error) ?? QUICK_ADD_COPY.failed,
          });
        });
    },
    [loadAction, loading, pathname],
  );
  const restoreFocus = useCallback((event: Event): void => {
    event.preventDefault();
    returnFocusRef.current?.focus();
  }, []);
  const closeDialog = useCallback((): void => {
    // Keep the dialog's content through its closing animation.
    if (typeof state === "object") {
      setState({ ...state, open: false });
    }
  }, [state]);
  const ready = typeof state === "object" && state.kind === "ready" && state;

  return (
    <>
      <Button
        aria-busy={loading}
        className="w-full justify-start"
        onClick={openDialog}
      >
        <Icon name="plus" />
        {QUICK_ADD_COPY.panelItem}
      </Button>
      <FormDialog
        title={QUICK_ADD_COPY.heading}
        closeLabel={QUICK_ADD_COPY.close}
        descriptionId={introId}
        trigger={null}
        open={typeof state === "object" && state.open}
        onOpenChange={closeDialog}
        onCloseAutoFocus={restoreFocus}
      >
        <p className="text-muted" id={introId}>
          {QUICK_ADD_COPY.intro}
        </p>
        {ready && ready.quests.length === 0 && (
          <Notice>
            {QUICK_ADD_COPY.noQuests}{" "}
            <Link href="/quests" onClick={closeDialog}>
              {QUICK_ADD_COPY.noQuestsLink}
            </Link>
          </Notice>
        )}
        {ready && ready.quests.length > 0 && (
          <QuickAddForm
            questId={ready.questId}
            quests={ready.quests}
            saveAction={saveAction}
          />
        )}
        {typeof state === "object" && state.kind === "failed" && (
          <Alert>{state.message}</Alert>
        )}
      </FormDialog>
    </>
  );
}

export { QuickAdd };
