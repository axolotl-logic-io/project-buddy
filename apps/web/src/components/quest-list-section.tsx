"use client";

import type { Route } from "next";
import {
  type JSX,
  type KeyboardEvent,
  type SubmitEvent,
  useCallback,
  useEffect,
  useId,
  useOptimistic,
  useRef,
  useState,
} from "react";
import { reportAsyncEventFailure } from "@/components/async-event.ts";
import { CadenceMenu } from "@/components/cadence-menu.tsx";
import { useDateDialogs } from "@/components/date-dialogs.tsx";
import { dayWords } from "@/components/date-words.ts";
import type { DatedRow } from "@/components/dated.ts";
import type { PinChanger } from "@/components/folio-list.ts";
import { keepFocus } from "@/components/keep-focus.ts";
import {
  editorFor,
  useListChanges,
  useTallyCards,
} from "@/components/list-changes.ts";
import { holds, shownItems } from "@/components/list-filters.ts";
import { ListChangeNotices, ListItemRow } from "@/components/list-items.tsx";
import { useItemMove } from "@/components/move-item-dialog.tsx";
import { PinnedListHead } from "@/components/pinned-list-head.tsx";
import { RiteDialog } from "@/components/rite-dialog.tsx";
import { Button } from "@/components/ui/button.tsx";
import {
  EditableList,
  EditableListScope,
} from "@/components/ui/editable-list.tsx";
import { Alert } from "@/components/ui/form-message.tsx";
import { Icon } from "@/components/ui/icon.tsx";
import { NoticeSlot } from "@/components/ui/notice-slot.tsx";
import { useEntry } from "@/components/use-entry.ts";
import type { QuestId } from "@/ids.ts";
import type { ListItemChange, ListItemId } from "@/lists/list-item.ts";
import type { ListItem } from "@/lists/list-item-store.ts";
import type { MoveQuest } from "@/lists/list-move-choices.ts";
import type { List } from "@/lists/list-store.ts";
import type { Rite } from "@/rites/rite.ts";
import {
  type Cadence,
  type LocalDate,
  streakChains,
  type TaskHistory,
} from "@/streaks/streaks.ts";
import type { TallyQuest } from "@/tallies/tally.ts";
import { LIST_PAGE_COPY } from "@/ui/copy/list-page.ts";
import { LISTS_COPY } from "@/ui/copy/lists.ts";
import { QUEST_OVERVIEW_COPY } from "@/ui/copy/quest-overview.ts";

const NO_MOVE_QUESTS: readonly MoveQuest[] = [];

interface CheckChange {
  readonly id: ListItemId;
  readonly checkedOff: boolean;
}

// The list's items once a check-off is shown: the task takes its new
// mark, and a one-off task moves between the open tasks and Done.
function withCheck(
  items: readonly ListItem[],
  change: CheckChange,
): readonly ListItem[] {
  return items.map((item) => {
    if (item.id !== change.id) {
      return item;
    }
    return { ...item, checkedOff: change.checkedOff };
  });
}

// What a section does once a date is saved: its status says so.
function savedNothing(): void {
  // Nothing more.
}

// The editor under a pinned list's items: a field, Add and Done, and for
// a task list, the menu of whether its new tasks repeat. It stays open
// after each item, keeping the menu's choice; Done or Escape closes it.
function ListAdder({
  list,
  busy,
  onAdd,
  onClose,
}: {
  readonly list: List;
  readonly busy: boolean;
  readonly onAdd: (
    text: string,
    cadence: Cadence | undefined,
  ) => Promise<boolean>;
  readonly onClose: () => void;
}): JSX.Element {
  const hintId = useId();
  const editor = editorFor(list.type);
  const [cadence, setCadence] = useState<Cadence>();
  const addEntry = useCallback(
    (entry: string): Promise<boolean> => onAdd(entry, cadence),
    [cadence, onAdd],
  );
  const { text, problem, inputRef, change, submit } = useEntry(
    editor.validate,
    addEntry,
  );
  const label = QUEST_OVERVIEW_COPY.addTo(list.type, list.name);
  useEffect(() => {
    inputRef.current?.focus();
  }, [inputRef]);
  const closeOnEscape = useCallback(
    (event: KeyboardEvent<HTMLInputElement>): void => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        onClose();
      }
    },
    [onClose],
  );
  let hint = (
    <p id={hintId} className="list-adder-hint">
      {QUEST_OVERVIEW_COPY.adder.hint}
    </p>
  );
  if (problem !== undefined) {
    hint = (
      <p id={hintId} className="error-text list-adder-hint">
        {problem}
      </p>
    );
  }
  const submitEntry = useCallback(
    (event: SubmitEvent<HTMLFormElement>): void => {
      reportAsyncEventFailure(submit(event));
    },
    [submit],
  );
  return (
    <form className="list-adder" aria-label={label} onSubmit={submitEntry}>
      <input
        ref={inputRef}
        className="input-field"
        aria-label={label}
        aria-describedby={hintId}
        aria-invalid={problem !== undefined}
        placeholder={editor.placeholder}
        value={text}
        onChange={change}
        onKeyDown={closeOnEscape}
      />
      {list.type === "task" && (
        <CadenceMenu
          cadence={cadence}
          onChange={setCadence}
          inputRef={inputRef}
          disabled={busy}
        />
      )}
      <Button type="submit" disabled={busy}>
        {QUEST_OVERVIEW_COPY.adder.add}
      </Button>
      <Button variant="secondary" onClick={onClose}>
        {QUEST_OVERVIEW_COPY.adder.done}
      </Button>
      {hint}
    </form>
  );
}

// A pinned list on the quest's Overview, in full: its heading row, its
// items, editable in place, then Add, which opens an editor for new items
// above them, and a candle that opens the rite dialog. A task list shows
// its open one-off tasks and its recurring tasks with their streaks, and
// folds its done one-off tasks under Done; a one-off task checked off
// moves there at once. target marks the list the add box adds to. While
// the add box holds a search, the list shows only the items that hold it,
// marked, and says so when none does. rites is undefined while a
// performance runs, which hides the candle. A Dates list shows its dates
// of today or later, each with its leaf, which opens Change date, and its
// Add opens the Add a date dialog.
function QuestListSection({
  questId,
  list,
  contents,
  moveQuests = NO_MOVE_QUESTS,
  href,
  history,
  tallies,
  next,
  rites,
  target,
  search,
  today,
  onPin,
}: {
  readonly questId: QuestId;
  readonly list: List;
  readonly contents: readonly ListItem[];
  readonly moveQuests?: readonly MoveQuest[];
  readonly href: Route;
  readonly history: TaskHistory | undefined;
  readonly tallies: TallyQuest | undefined;
  readonly next: ListItemId | undefined;
  // The rites the candle offers, or undefined while a performance runs.
  readonly rites: readonly Rite[] | undefined;
  readonly target: boolean;
  // The add box's search, or "" when there is none.
  readonly search: string;
  // The quest's today, which its dates are shown against.
  readonly today?: LocalDate | undefined;
  readonly onPin: PinChanger;
}): JSX.Element {
  const headingId = useId();
  const doneId = useId();
  const sectionRef = useRef<HTMLElement>(null);
  const openRef = useRef<HTMLButtonElement>(null);
  const [adding, setAdding] = useState(false);
  const [doneOpen, setDoneOpen] = useState(false);
  const changes = useListChanges(questId);
  const { runOn, busy } = changes;
  const tally = useTallyCards(questId, tallies, busy);
  const [items, showCheck] = useOptimistic(contents, withCheck);
  const shown = shownItems(list, items, today);
  let done: ListItem[] = [];
  if (list.type === "task") {
    done = items.filter(
      ({ checkedOff, recurring }) => checkedOff && !recurring,
    );
  }
  const dates = useDateDialogs({
    list,
    contents,
    today,
    changes,
    onSaved: savedNothing,
  });
  const { add: addDate, change: changeDate, fresh, move } = dates;
  const itemMove = useItemMove({
    questId,
    list,
    quests: moveQuests,
    changes,
    toDate: move,
    fallback: openRef,
  });
  const runHere = useCallback(
    (change: ListItemChange): Promise<boolean> => runOn(list, change),
    [runOn, list],
  );
  const run = useCallback(
    (change: ListItemChange): Promise<boolean> => {
      if (change.kind !== "check") {
        return runHere(change);
      }
      // A one-off task checked off, or one unchecked under Done, leaves
      // its place.
      const item = items.find(({ id }) => id === change.id);
      if (item?.recurring === false) {
        keepFocus(sectionRef.current, openRef.current);
      }
      return runOn(list, change, {
        show: () => {
          showCheck(change);
        },
      });
    },
    [items, list, runHere, runOn, showCheck],
  );
  const add = useCallback(
    (text: string, cadence: Cadence | undefined): Promise<boolean> => {
      if (cadence === undefined) {
        return runHere({ kind: "add", text });
      }
      return runHere({ kind: "add", text, cadence });
    },
    [runHere],
  );
  const startAdding = useCallback((): void => {
    if (list.type === "date") {
      addDate("", openRef.current);
      return;
    }
    setAdding(true);
  }, [addDate, list.type]);
  const stopAdding = useCallback((): void => {
    setAdding(false);
    queueMicrotask(() => openRef.current?.focus());
  }, []);
  const toggleDone = useCallback((): void => {
    setDoneOpen((shownNow) => !shownNow);
  }, []);
  let chains: ReturnType<typeof streakChains> = new Map();
  if (history !== undefined) {
    chains = streakChains(
      history,
      shown.flatMap(
        ({ taskNumber, text, checkedOff, recurring, cadence, createdAt }) => {
          if (taskNumber === null || !recurring) {
            return [];
          }
          return [
            { number: taskNumber, text, cadence, done: checkedOff, createdAt },
          ];
        },
      ),
    );
  }
  const open = shown.filter(({ checkedOff }) => !checkedOff).length;
  const size = QUEST_OVERVIEW_COPY.listSize(list.type, {
    total: shown.length,
    open,
  });
  let inView = shown;
  let doneInView = done;
  let doneShown = doneOpen;
  if (search !== "") {
    inView = shown.filter((item) => holds(item, search));
    doneInView = done.filter((item) => holds(item, search));
    if (doneInView.length > 0) {
      doneShown = true;
    }
  }
  let layout: "rows" | "cards" = "rows";
  if (list.type === "tally") {
    layout = "cards";
  }
  function row(item: ListItem): JSX.Element {
    const chain = chains.get(item.taskNumber ?? 0);
    let note: string | undefined;
    if (item.recurring && chain !== undefined) {
      note = QUEST_OVERVIEW_COPY.streak(chain);
    }
    let dated: DatedRow | undefined;
    if (list.type === "date" && item.day !== null && today !== undefined) {
      dated = {
        words: dayWords(item.day, today),
        fresh: fresh?.day === item.day && fresh.text === item.text,
        change: changeDate,
      };
    }
    return (
      <ListItemRow
        key={item.id}
        questId={questId}
        item={item}
        list={list}
        showMove={itemMove.show}
        card={tally.cardOf(item)}
        run={run}
        busy={busy}
        note={note}
        next={item.id === next}
        match={search}
        dated={dated}
      />
    );
  }
  return (
    <EditableListScope blocked={busy}>
      <section
        aria-labelledby={headingId}
        className="pinned-list list-section"
        data-target={target}
        ref={sectionRef}
      >
        <PinnedListHead
          list={list}
          href={href}
          size={size}
          headingId={headingId}
          onPin={onPin}
        />
        {/* A list item that leaves gives its room to the notice. */}
        <NoticeSlot fresh={search}>
          {inView.length > 0 && (
            <EditableList label={list.name} layout={layout}>
              {inView.map(row)}
            </EditableList>
          )}
          {inView.length === 0 && search !== "" && (
            <p className="list-page-empty">
              {LIST_PAGE_COPY.noMatch(list.type, search)}
            </p>
          )}
          <ListChangeNotices changes={changes} other={tally.status} />
          {tally.problem !== undefined && <Alert>{tally.problem}</Alert>}
        </NoticeSlot>
        {adding === true && (
          <ListAdder list={list} busy={busy} onAdd={add} onClose={stopAdding} />
        )}
        <div className="pinned-foot">
          <Button
            ref={openRef}
            variant="quiet"
            className="list-section-add"
            aria-label={QUEST_OVERVIEW_COPY.addTo(list.type, list.name)}
            aria-expanded={adding}
            onClick={startAdding}
          >
            <Icon name="plus" />
            {LISTS_COPY.addListItem(list.type)}
          </Button>
          {rites !== undefined && rites.length > 0 && (
            <RiteDialog list={list} rites={rites} />
          )}
          {/* While a performance runs the candle's place stays, so starting
              one moves nothing in the row. */}
          {rites === undefined && (
            <span aria-hidden={true} className="rite-open-room" />
          )}
          {done.length > 0 && (
            <Button
              variant="quiet"
              className="pinned-fold"
              aria-expanded={doneShown}
              aria-controls={doneId}
              onClick={toggleDone}
            >
              <Icon name="chevron-right" />
              {QUEST_OVERVIEW_COPY.pinned.done(done.length)}
            </Button>
          )}
        </div>
        {done.length > 0 && (
          <div
            id={doneId}
            className="pinned-folded"
            hidden={doneShown !== true}
          >
            {doneInView.length > 0 && (
              <EditableList label={LISTS_COPY.done}>
                {doneInView.map(row)}
              </EditableList>
            )}
          </div>
        )}
        {itemMove.dialog}
        {dates.dialog}
      </section>
    </EditableListScope>
  );
}

export { QuestListSection };
