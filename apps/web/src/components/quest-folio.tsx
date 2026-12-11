"use client";

import {
  type JSX,
  startTransition,
  useCallback,
  useId,
  useLayoutEffect,
  useOptimistic,
  useRef,
  useState,
} from "react";
import { AllListsTable } from "@/components/all-lists-table.tsx";
import { EssayListSection } from "@/components/essay/essay-list-section.tsx";
import type { FolioList, PinChanger } from "@/components/folio-list.ts";
import { NewListDialog } from "@/components/new-list-dialog.tsx";
import type { NewListZotero } from "@/components/new-list-zotero.ts";
import { QuestListSection } from "@/components/quest-list-section.tsx";
import {
  ScrollCount,
  ScrollCountSeparator,
} from "@/components/scroll-heading.tsx";
import { FolioDivider } from "@/components/ui/folio-divider.tsx";
import {
  FolioSection,
  FolioSectionHeading,
} from "@/components/ui/folio-section.tsx";
import { Alert, FormStatus } from "@/components/ui/form-message.tsx";
import { Icon } from "@/components/ui/icon.tsx";
import {
  ReorderableItem,
  ReorderableList,
} from "@/components/ui/reorderable-list.tsx";
import { ZoteroListSection } from "@/components/zotero/zotero-list-section.tsx";
import { withUpdateFeedback } from "@/errors/action-error.ts";
import type { QuestId } from "@/ids.ts";
import { LIST_ID, type ListId } from "@/lists/list.ts";
import type { MoveQuest } from "@/lists/list-move-choices.ts";
import {
  pinListAction,
  placePinnedListAction,
} from "@/lists/list-pin-actions.ts";
import {
  type ListPin,
  type PinEdge,
  pinRows,
  withPinChange,
} from "@/lists/list-pin-layout.ts";
import type { Rite } from "@/rites/rite.ts";
import type { LocalDate, TaskHistory } from "@/streaks/streaks.ts";
import type { TallyQuest } from "@/tallies/tally.ts";
import { QUEST_OVERVIEW_COPY } from "@/ui/copy/quest-overview.ts";

const NO_MOVE_QUESTS: readonly MoveQuest[] = [];

const PINNED_COPY: typeof QUEST_OVERVIEW_COPY.pinned =
  QUEST_OVERVIEW_COPY.pinned;

// Pinned lists in their shared arrangement, stacked in reading order
// when the page is too narrow for paired cards.
function PinnedLists({
  questId,
  pinned,
  moveQuests,
  history,
  tallies,
  rites,
  today,
  hasLists,
  onPin,
  onMove,
}: {
  readonly questId: QuestId;
  readonly pinned: readonly (readonly FolioList[])[];
  readonly moveQuests: readonly MoveQuest[];
  readonly history: TaskHistory | undefined;
  readonly tallies: TallyQuest | undefined;
  readonly rites: readonly Rite[] | undefined;
  readonly today: LocalDate | undefined;
  // Whether the quest has any list to pin, which the hint needs.
  readonly hasLists: boolean;
  readonly onPin: PinChanger;
  readonly onMove: (
    id: string,
    target: string | undefined,
    edge?: PinEdge,
  ) => Promise<boolean>;
}): JSX.Element {
  const headingId = useId();
  const count = pinned.flat().length;
  return (
    <FolioSection aria-labelledby={headingId}>
      <div className="after:border-t-(length:--rule-width) flex flex-wrap items-baseline gap-x-2 after:min-w-4 after:flex-1 after:self-center after:border-line/45">
        <FolioSectionHeading id={headingId}>
          {PINNED_COPY.title}{" "}
          <ScrollCount className="text-sm">
            {PINNED_COPY.count(count)}
          </ScrollCount>
        </FolioSectionHeading>
        {count > 1 && (
          <p className="inline-flex items-baseline gap-1 font-body font-normal text-muted text-sm normal-case tracking-normal [&_.icon]:self-center">
            <ScrollCountSeparator /> {PINNED_COPY.dragHint.before}{" "}
            <Icon name="grip" /> {PINNED_COPY.dragHint.after}
          </p>
        )}
      </div>
      {count === 0 && hasLists && (
        <p className="text-muted text-sm">{PINNED_COPY.none}</p>
      )}
      <div className="@container">
        <ReorderableList
          label={PINNED_COPY.title}
          className="@folio:tile-columns-two grid grid-cols-folio-tiles items-start gap-3"
          layout="tiles"
          onMove={onMove}
        >
          {pinned.flatMap((row) =>
            row.map(({ list, contents, href, zotero, essay }) => {
              let card: JSX.Element;
              if (essay !== undefined) {
                card = (
                  <EssayListSection
                    list={list}
                    href={href}
                    essay={essay}
                    onPin={onPin}
                  />
                );
              } else if (zotero === undefined) {
                card = (
                  <QuestListSection
                    questId={questId}
                    list={list}
                    contents={contents}
                    moveQuests={moveQuests}
                    href={href}
                    history={history}
                    tallies={tallies}
                    rites={rites}
                    today={today}
                    onPin={onPin}
                  />
                );
              } else {
                card = (
                  <ZoteroListSection
                    zotero={zotero}
                    href={href}
                    onPin={onPin}
                  />
                );
              }
              return (
                <ReorderableItem
                  key={list.id}
                  id={list.id}
                  className="group/pinned-tile flex min-w-0 flex-col @folio:data-[tile-paired=false]:col-span-full data-drop-edge:after:pointer-events-none data-drop-edge:after:absolute data-[drop-edge=above]:after:inset-x-0 data-[drop-edge=below]:after:inset-x-0 data-[drop-edge=left]:after:inset-y-0 data-[drop-edge=right]:after:inset-y-0 data-[drop-edge=above]:after:top-0 data-[drop-edge=right]:after:right-0 data-[drop-edge=below]:after:bottom-0 data-[drop-edge=left]:after:left-0 data-drop-edge:after:z-10 data-[drop-edge=above]:after:h-1 data-[drop-edge=below]:after:h-1 data-[drop-edge=left]:after:w-1 data-[drop-edge=right]:after:w-1 data-drop-edge:after:rounded-control data-drop-edge:after:bg-primary"
                  tileLabel={list.name}
                  data-tile-paired={row.length === 2}
                >
                  {card}
                </ReorderableItem>
              );
            }),
          )}
        </ReorderableList>
      </div>
    </FolioSection>
  );
}

// The quest's lists on its Overview, under its name: the pinned lists in
// full, then a table of all the lists, with New list under it. pins are
// the pinned lists' saved arrangement.
function QuestFolio({
  questId,
  lists,
  pins: savedPins,
  history,
  moveQuests = NO_MOVE_QUESTS,
  tallies,
  rites,
  newListZotero,
  today,
}: {
  readonly questId: QuestId;
  readonly lists: readonly FolioList[];
  readonly pins: readonly ListPin[];
  readonly history: TaskHistory | undefined;
  readonly moveQuests?: readonly MoveQuest[];
  readonly tallies: TallyQuest | undefined;
  readonly rites: readonly Rite[] | undefined;
  // Zotero setup in New list, for the quest's owner alone.
  readonly newListZotero: NewListZotero | undefined;
  // The quest's today, which its dates are shown against.
  readonly today: LocalDate | undefined;
}): JSX.Element {
  const [pins, showPinChange] = useOptimistic(savedPins, withPinChange);
  const [problem, setProblem] = useState<string | undefined>();
  // Says which list New list made.
  const [made, setMade] = useState<string | undefined>();
  // A list unpinned from its own pin, whose row's pin takes focus once its
  // pinned list is gone.
  const unpinnedRef = useRef<ListId | undefined>(undefined);
  useLayoutEffect(() => {
    const id = unpinnedRef.current;
    if (id === undefined || pins.some((entry) => entry.id === id)) {
      return;
    }
    unpinnedRef.current = undefined;
    if (document.activeElement !== document.body) {
      return;
    }
    document
      .querySelector<HTMLButtonElement>(
        `[data-pin-toggle="${id}"][data-place="all-lists"]`,
      )
      ?.focus();
  });
  const pin = useCallback(
    (id: ListId, pinned: boolean): void => {
      setProblem(undefined);
      if (!pinned) {
        unpinnedRef.current = id;
      }
      startTransition(async () => {
        showPinChange({ kind: "pin", id, pinned });
        const result = await withUpdateFeedback(
          () => pinListAction(questId, id, pinned),
          (message) => ({ ok: false, message }),
        );
        if (!result.ok) {
          setProblem(result.message);
        }
      });
    },
    [questId, showPinChange],
  );
  const move = useCallback(
    (
      id: string,
      target: string | undefined,
      edge?: PinEdge,
    ): Promise<boolean> => {
      const moved = LIST_ID.safeParse(id).data;
      const destination = LIST_ID.optional().safeParse(target);
      if (moved === undefined || !destination.success) {
        return Promise.resolve(false);
      }
      setProblem(undefined);
      return new Promise<boolean>((saved) => {
        startTransition(async () => {
          showPinChange({
            kind: "move",
            id: moved,
            target: destination.data,
            edge,
          });
          const result = await withUpdateFeedback(
            () => placePinnedListAction(questId, moved, destination.data, edge),
            (message) => ({ ok: false, message }),
          );
          if (!result.ok) {
            setProblem(result.message);
          }
          saved(result.ok);
        });
      });
    },
    [questId, showPinChange],
  );
  const showMade = useCallback((name: string): void => {
    setMade(QUEST_OVERVIEW_COPY.allLists.made(name));
  }, []);
  const byId = new Map(lists.map((folio) => [folio.list.id, folio]));
  const pinnedRows = pinRows(pins).map((row) =>
    row.flatMap((id) => {
      const folio = byId.get(id);
      if (folio === undefined) {
        return [];
      }
      return [folio];
    }),
  );
  return (
    <>
      {problem !== undefined && <Alert>{problem}</Alert>}
      <PinnedLists
        questId={questId}
        pinned={pinnedRows}
        moveQuests={moveQuests}
        history={history}
        tallies={tallies}
        rites={rites}
        today={today}
        hasLists={lists.length > 0}
        onPin={pin}
        onMove={move}
      />
      {lists.length > 0 && <FolioDivider />}
      <AllListsTable
        lists={lists}
        pins={pins.map(({ id }) => id)}
        today={today}
        onPin={pin}
        newList={
          <>
            <FormStatus>{made}</FormStatus>
            <NewListDialog
              questId={questId}
              zotero={newListZotero}
              onMade={showMade}
            />
          </>
        }
      />
    </>
  );
}

export { QuestFolio };
