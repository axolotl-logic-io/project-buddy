"use client";

import type { Route } from "next";
import {
  type JSX,
  useCallback,
  useId,
  useOptimistic,
  useRef,
  useState,
} from "react";
import { useDateDialogs } from "@/components/date-dialogs.tsx";
import { dayWords } from "@/components/date-words.ts";
import type { DatedRow } from "@/components/dated.ts";
import type { PinChanger } from "@/components/folio-list.ts";
import { keepFocus } from "@/components/keep-focus.ts";
import { ListAddDialog } from "@/components/list-add-dialog.tsx";
import { useListChanges, useTallyCards } from "@/components/list-changes.ts";
import { shownItems } from "@/components/list-filters.ts";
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
import type { QuestId } from "@/ids.ts";
import { splitPast } from "@/lists/dates.ts";
import {
  LIST_ITEM_CHANGE,
  type ListItemChange,
  type ListItemId,
} from "@/lists/list-item.ts";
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
import { DATES_COPY } from "@/ui/copy/dates.ts";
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

// A pinned list on the quest's Overview, in full: its heading row, its
// items, editable in place and, outside a Dates list, dragged by their
// handles into their order, then Add, which opens a dialog that adds a
// list item, and a candle that opens the rite dialog. Closing the dialog
// returns focus to Add. A task list shows its open one-off tasks and its
// recurring tasks with their streaks, and folds its done one-off tasks
// under Done; a one-off task checked off moves there at once. rites is
// undefined while a performance runs, which hides the candle. A Dates
// list shows its dates of today or later, each with its leaf, which opens
// Change date, and folds its past dates under Past; its Add opens the Add
// a date dialog.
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
  // The quest's today, which its dates are shown against.
  readonly today?: LocalDate | undefined;
  readonly onPin: PinChanger;
}): JSX.Element {
  const headingId = useId();
  const foldId = useId();
  const sectionRef = useRef<HTMLElement>(null);
  const openRef = useRef<HTMLButtonElement>(null);
  const [adding, setAdding] = useState<boolean>(false);
  const [foldOpen, setFoldOpen] = useState<boolean>(false);
  const changes = useListChanges(questId);
  const { runOn, busy, problem } = changes;
  const tally = useTallyCards(questId, tallies, busy);
  const [items, showCheck] = useOptimistic(contents, withCheck);
  const shown = shownItems(list, items, today);
  // The items the list folds away: a task list's done one-off tasks, and
  // a Dates list's past dates.
  let folded: ListItem[] = [];
  let foldLabel = QUEST_OVERVIEW_COPY.pinned.done;
  let foldName = LISTS_COPY.done;
  if (list.type === "task") {
    folded = items.filter(
      ({ checkedOff, recurring }) => checkedOff && !recurring,
    );
  } else if (list.type === "date" && today !== undefined) {
    ({ past: folded } = splitPast(items, today));
    foldLabel = QUEST_OVERVIEW_COPY.pinned.past;
    foldName = DATES_COPY.past;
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
  // Drags an item to just before another, or to the end, as on the
  // list's page.
  const place = useCallback(
    (id: string, before: string | undefined): Promise<boolean> => {
      const change = LIST_ITEM_CHANGE.safeParse({
        kind: "place",
        id,
        before,
      }).data;
      if (change === undefined) {
        return Promise.resolve(false);
      }
      return runHere(change);
    },
    [runHere],
  );
  // A Dates list keeps its dates in day order, so only other lists
  // reorder.
  let onMove: typeof place | undefined;
  if (list.type !== "date") {
    onMove = place;
  }
  // A saved list item closes the dialog.
  const add = useCallback(
    async (text: string, cadence: Cadence | undefined): Promise<boolean> => {
      let change: ListItemChange = { kind: "add", text };
      if (cadence !== undefined) {
        change = { ...change, cadence };
      }
      const saved = await runHere(change);
      if (saved) {
        setAdding(false);
      }
      return saved;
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
  const addClosed = useCallback((event: Event): void => {
    event.preventDefault();
    openRef.current?.focus();
  }, []);
  const toggleFold = useCallback((): void => {
    setFoldOpen((shownNow) => !shownNow);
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
        dated={dated}
      />
    );
  }
  return (
    <EditableListScope blocked={busy}>
      <section
        aria-labelledby={headingId}
        className="pinned-list list-section"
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
        <NoticeSlot>
          {shown.length > 0 && (
            <EditableList label={list.name} layout={layout} onMove={onMove}>
              {shown.map(row)}
            </EditableList>
          )}
          <ListChangeNotices changes={changes} other={tally.status} />
          {tally.problem !== undefined && <Alert>{tally.problem}</Alert>}
        </NoticeSlot>
        <div className="pinned-foot">
          <Button
            ref={openRef}
            variant="quiet"
            className="list-section-add"
            aria-label={QUEST_OVERVIEW_COPY.addTo(list.type, list.name)}
            aria-haspopup="dialog"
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
          {folded.length > 0 && (
            <Button
              variant="quiet"
              className="pinned-fold"
              aria-expanded={foldOpen}
              aria-controls={foldId}
              onClick={toggleFold}
            >
              <Icon name="chevron-right" />
              {foldLabel(folded.length)}
            </Button>
          )}
        </div>
        {folded.length > 0 && (
          <div id={foldId} className="pinned-folded" hidden={!foldOpen}>
            <EditableList label={foldName}>{folded.map(row)}</EditableList>
          </div>
        )}
        {list.type !== "date" && (
          <ListAddDialog
            list={list}
            contents={contents}
            open={adding}
            onOpenChange={setAdding}
            problem={problem}
            onAdd={add}
            onClosed={addClosed}
          />
        )}
        {itemMove.dialog}
        {dates.dialog}
      </section>
    </EditableListScope>
  );
}

export { QuestListSection };
