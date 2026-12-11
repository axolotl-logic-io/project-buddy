"use client";

import type { Route } from "next";
import {
  type ComponentProps,
  type JSX,
  useCallback,
  useOptimistic,
  useRef,
  useState,
} from "react";
import { useDateDialogs } from "@/components/date-dialogs.tsx";
import { dayWords } from "@/components/date-words.ts";
import type { DatedRow } from "@/components/dated.ts";
import type { PinChanger } from "@/components/folio-list.ts";
import { keepFocus } from "@/components/keep-focus.ts";
import { useListChanges, useTallyCards } from "@/components/list-changes.ts";
import { shownItems } from "@/components/list-filters.ts";
import { ListItemDialog } from "@/components/list-item-dialog.tsx";
import { ListChangeNotices, ListItemRow } from "@/components/list-items.tsx";
import { useItemMove } from "@/components/move-item-dialog.tsx";
import { PinnedListCard } from "@/components/pinned-list-card.tsx";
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
  type LocalDate,
  streakChains,
  type TaskHistory,
} from "@/streaks/streaks.ts";
import type { TallyQuest } from "@/tallies/tally.ts";
import { LISTS_COPY } from "@/ui/copy/lists.ts";
import { QUEST_OVERVIEW_COPY } from "@/ui/copy/quest-overview.ts";

const NO_MOVE_QUESTS: readonly MoveQuest[] = [];

interface CheckChange {
  readonly id: ListItemId;
  readonly checkedOff: boolean;
}

// The list's items once a check-off is shown: the task takes its new
// mark, and a one-off task checked off leaves the list.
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

// A pinned scroll on the quest's Overview, with its imprints, Add and a
// candle that opens the rite dialog. Add and Edit open dialogs and return
// focus to their openers. A task scroll shows its open one-off tasks and
// its recurring tasks with their streaks. A one-off task checked off
// leaves at once, and its Scroll page keeps it under Done. rites is
// undefined while a performance runs, which hides the candle. A Dates
// scroll shows its dates of today or later. Each leaf opens Change date,
// and Add opens the dialog that asks for the date's day.
function QuestListSection({
  questId,
  list,
  contents,
  moveQuests = NO_MOVE_QUESTS,
  href,
  history,
  tallies,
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
  // The rites the candle offers, or undefined while a performance runs.
  readonly rites: readonly Rite[] | undefined;
  // The quest's today, which its dates are shown against.
  readonly today?: LocalDate | undefined;
  readonly onPin: PinChanger;
}): JSX.Element {
  const sectionRef = useRef<HTMLElement>(null);
  const openRef = useRef<HTMLButtonElement>(null);
  const [itemDialog, setItemDialog] =
    useState<ComponentProps<typeof ListItemDialog>["choice"]>();
  const editItem = useCallback((item: ListItem, opener: HTMLElement): void => {
    setItemDialog({ kind: "edit", item, opener });
  }, []);
  const closeItemDialog = useCallback((): void => {
    setItemDialog(undefined);
  }, []);
  const changes = useListChanges(questId);
  const { runOn, busy } = changes;
  const tally = useTallyCards(questId, tallies, busy);
  const [items, showCheck] = useOptimistic(contents, withCheck);
  const shown = shownItems(list, items, today);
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
      // A one-off task checked off leaves the list.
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
  const startAdding = useCallback((): void => {
    if (list.type === "date") {
      addDate("", openRef.current);
      return;
    }
    setItemDialog({ kind: "add" });
  }, [addDate, list.type]);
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
        dated={dated}
        onEditItem={editItem}
      />
    );
  }
  return (
    <EditableListScope blocked={busy}>
      <PinnedListCard
        list={list}
        href={href}
        size={size}
        onPin={onPin}
        ref={sectionRef}
      >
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
        <div className="-mx-1.5 flex flex-wrap items-center gap-x-1 border-line/50 border-t text-sm [.pinned-head+&]:border-t-0">
          <Button
            ref={openRef}
            variant="quiet"
            className="shrink-0 gap-1.5 px-2 font-normal text-primary text-sm underline decoration-1 underline-offset-4"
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
            <span aria-hidden={true} className="w-(--target-size) shrink-0" />
          )}
        </div>
        {itemDialog !== undefined && (
          <ListItemDialog
            choice={itemDialog}
            list={list}
            contents={contents}
            run={runOn}
            addButton={openRef}
            onClose={closeItemDialog}
          />
        )}
        {itemMove.dialog}
        {dates.dialog}
      </PinnedListCard>
    </EditableListScope>
  );
}

export { QuestListSection };
