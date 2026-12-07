"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { type JSX, type ReactNode, useCallback, useRef } from "react";
import { useDateDialogs } from "@/components/date-dialogs.tsx";
import { dayWords } from "@/components/date-words.ts";
import type { DatedRow } from "@/components/dated.ts";
import { useListChanges, useTallyCards } from "@/components/list-changes.ts";
import { useListHandoff } from "@/components/list-handoff.ts";
import { ListChangeNotices, ListItemRow } from "@/components/list-items.tsx";
import { useItemMove } from "@/components/move-item-dialog.tsx";
import { Button } from "@/components/ui/button.tsx";
import { EditableListScope } from "@/components/ui/editable-list.tsx";
import { Alert } from "@/components/ui/form-message.tsx";
import { FrameCorners } from "@/components/ui/frame-corners.tsx";
import { Icon } from "@/components/ui/icon.tsx";
import type { SavedQuestAction } from "@/components/use-quest-action.ts";
import type { QuestId } from "@/ids.ts";
import type { ListItemChange } from "@/lists/list-item.ts";
import type { ListItem } from "@/lists/list-item-store.ts";
import type { MoveQuest } from "@/lists/list-move-choices.ts";
import { type ListAddress, listPath } from "@/lists/list-path.ts";
import type { List } from "@/lists/list-store.ts";
import {
  type LocalDate,
  type StreakChain,
  streakChains,
  type TaskHistory,
} from "@/streaks/streaks.ts";
import type { TallyQuest } from "@/tallies/tally.ts";
import { LIST_ITEM_PAGE_COPY as COPY } from "@/ui/copy/list-item-page.ts";

function ListItemPage({
  questId,
  list,
  item,
  moveQuests,
  today,
  tallies,
  dateItems,
  history,
  children,
}: {
  readonly questId: QuestId;
  readonly item: ListItem;
  readonly list: List;
  readonly moveQuests: readonly MoveQuest[];
  readonly today: LocalDate | undefined;
  readonly tallies: TallyQuest | undefined;
  readonly dateItems?: readonly ListItem[] | undefined;
  readonly history: TaskHistory | undefined;
  readonly children: ReactNode;
}): JSX.Element {
  const router = useRouter();
  const backRef = useRef<HTMLAnchorElement>(null);
  const { offer } = useListHandoff(undefined);
  const { id: itemId } = item;
  const { id: listId } = list;
  const leave = useCallback(
    (change: ListItemChange, status: string, saved: SavedQuestAction): void => {
      if (saved.undoVersion === undefined) {
        return;
      }
      if (change.kind === "remove") {
        const target = { questId, listId };
        offer({ source: target, target, version: saved.undoVersion, status });
        router.replace(listPath(target));
      } else if (change.kind === "move") {
        const source = { questId, listId, itemId };
        const target = {
          questId: change.destinationQuest ?? questId,
          listId: change.destination,
          itemId,
        };
        offer({ source, target, version: saved.undoVersion, status });
        router.replace(listPath(target));
      }
    },
    [itemId, listId, offer, questId, router],
  );
  const moveBack = useCallback(
    (source: ListAddress): void => {
      router.replace(listPath(source));
    },
    [router],
  );
  const changes = useListChanges(questId, {
    listId,
    itemId,
    onSaved: leave,
    onMoveUndo: moveBack,
  });
  const { runOn, busy } = changes;
  const run = useCallback(
    (change: ListItemChange): Promise<boolean> => runOn(list, change),
    [list, runOn],
  );
  const contents = dateItems ?? [item];
  const dates = useDateDialogs({ list, contents, today, changes });
  const tally = useTallyCards(questId, tallies, busy);
  const move = useItemMove({
    questId,
    list,
    quests: moveQuests,
    changes,
    toDate: dates.move,
    fallback: backRef,
  });
  let dated: DatedRow | undefined;
  if (item.day !== null && today !== undefined && list.type === "date") {
    dated = {
      words: dayWords(item.day, today),
      fresh: dates.fresh?.day === item.day,
      change: dates.change,
    };
  }
  let chain: StreakChain | undefined;
  if (history !== undefined && item.recurring && item.taskNumber !== null) {
    chain = streakChains(history, [
      {
        number: item.taskNumber,
        text: item.text,
        cadence: item.cadence,
        done: item.checkedOff,
        createdAt: item.createdAt,
      },
    ]).get(item.taskNumber);
  }
  return (
    <div className="page-workspace quest-folio list-item-page">
      <FrameCorners />
      <Link
        ref={backRef}
        className="list-page-back"
        href={listPath({ questId, listId })}
        aria-label={COPY.back(list.name)}
      >
        <Icon name="chevron-left" />
        <span className="list-page-back-name">{list.name}</span>
      </Link>
      <EditableListScope blocked={busy}>
        <ListItemRow
          questId={questId}
          list={list}
          item={item}
          standalone={true}
          run={run}
          busy={busy}
          dated={dated}
          card={tally.cardOf(item)}
          chain={chain}
          showMove={move.show}
        />
        <ListChangeNotices changes={changes} other={tally.status} />
        {tally.problem !== undefined && <Alert>{tally.problem}</Alert>}
        {dates.dialog}
        {move.dialog}
      </EditableListScope>
      {children}
    </div>
  );
}

function ItemNotesUnavailable(): JSX.Element {
  const router = useRouter();
  const retry = useCallback((): void => {
    router.refresh();
  }, [router]);
  return (
    <div className="list-item-notes">
      <Alert>{COPY.unavailable}</Alert>
      <Button variant="secondary" onClick={retry}>
        {COPY.tryAgain}
      </Button>
    </div>
  );
}

export { ItemNotesUnavailable, ListItemPage };
