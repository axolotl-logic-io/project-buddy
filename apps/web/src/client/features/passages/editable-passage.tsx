"use client";

import type { Route } from "next";
import {
  type ComponentProps,
  type JSX,
  type ReactNode,
  type RefObject,
  useCallback,
  useOptimistic,
  useRef,
  useState,
} from "react";
import { useDateDialogs } from "@/client/features/passages/date-dialog-state.ts";
import { DateDialog } from "@/client/features/passages/date-dialogs.tsx";
import type { DateDraft, DatedRow } from "@/client/features/passages/dated.ts";
import { useItemMove } from "@/client/features/passages/item-move-state.ts";
import { ItemMoveDialog } from "@/client/features/passages/move-item-dialog.tsx";
import {
  editorFor,
  usePassageChanges,
  useTallyCards,
} from "@/client/features/passages/passage-changes.ts";
import { PassageSettings } from "@/client/features/passages/passage-settings.tsx";
import { SpellDialog } from "@/client/features/passages/spell-dialog.tsx";
import { keepFocus } from "@/client/shared/keep-focus.ts";
import { Button } from "@/client/shared/ui/button.tsx";
import { NoticeSlot } from "@/client/shared/ui/notice-slot.tsx";
import { PinnedPassageCard } from "@/client/shared/ui/pinned-card.tsx";
import { ReorderableList } from "@/client/shared/ui/placement.tsx";
import { useEntry } from "@/client/shared/use-entry.ts";
import type { MoveGrimoire } from "@/shared/contracts/passages/move-choices.ts";
import type { Passage } from "@/shared/contracts/passages/passage.ts";
import type { Spell } from "@/shared/contracts/passages/spell.ts";
import type { GrimoireId } from "@/shared/domain/ids.ts";
import { isPast } from "@/shared/domain/passages/dates.ts";
import { sameText } from "@/shared/domain/passages/passage.ts";
import { holds, shownItems } from "@/shared/domain/passages/passage-filters.ts";
import {
  SPELL_CHANGE,
  type SpellChange,
  type SpellId,
} from "@/shared/domain/passages/spell.ts";
import type { Cadence, LocalDate } from "@/shared/domain/streaks/streaks.ts";
import type { TallyGrimoire } from "@/shared/domain/tallies/tally.ts";
import { GRIMOIRE_OVERVIEW_COPY } from "@/shared/presentation/copy/grimoire-overview.ts";
import { LIBRARY_COPY } from "@/shared/presentation/copy/library.ts";
import { PASSAGE_PAGE_COPY } from "@/shared/presentation/copy/passage-page.ts";
import { PASSAGES_COPY } from "@/shared/presentation/copy/passages.ts";
import { dayWords } from "@/shared/presentation/dates/date-words.ts";
import { PassageHeader } from "@/shared/presentation/passages/passage-heading.tsx";
import type { PinChanger } from "@/shared/presentation/passages/passage-summary.ts";
import { FolioDivider } from "@/shared/presentation/ui/folio-divider.tsx";
import { mergeClasses } from "@/shared/presentation/ui/merge-classes.ts";
import { PageWorkspace } from "@/shared/presentation/ui/page-workspace.tsx";

import { PassageSearch, PassageSearchResults } from "./passage-search.tsx";
import { SpellRow } from "./spell-row.tsx";

const PREVIEW_SPELLS = 3;

interface PassageData {
  readonly questId: GrimoireId;
  readonly list: Passage;
  readonly contents: readonly Spell[];
  readonly moveGrimoires: readonly MoveGrimoire[];
  readonly tallies?: TallyGrimoire | undefined;
  readonly today?: LocalDate | undefined;
}

type PassageView =
  | { readonly view: "page" }
  | {
      readonly view: "preview";
      readonly heading?: boolean;
      readonly className?: string;
      readonly footer?: ReactNode;
    }
  | {
      readonly view: "matches";
      readonly query: string;
      readonly matches: readonly SpellId[];
    }
  | {
      readonly view: "pinned";
      readonly href: Route;
      readonly onPin: PinChanger;
    };

type PassageProps = PassageData & PassageView;

function withCheck(
  items: readonly Spell[],
  { id, checkedOff }: { readonly id: SpellId; readonly checkedOff: boolean },
): readonly Spell[] {
  return items.map((item) => {
    if (item.id === id) {
      return { ...item, checkedOff };
    }
    return item;
  });
}

// The Overview card and Library preview show the same open spells with
// different headings and add controls.
function PassageCardSpells({
  card,
  count,
  sectionRef,
  addRef,
  onAdd,
  children,
}: {
  readonly card: PassageData &
    Extract<PassageView, { view: "pinned" | "preview" }>;
  readonly count: number;
  readonly sectionRef: RefObject<HTMLElement | null>;
  readonly addRef: RefObject<HTMLButtonElement | null>;
  readonly onAdd: () => void;
  readonly children: ReactNode;
}): JSX.Element {
  const { list } = card;
  const size = GRIMOIRE_OVERVIEW_COPY.passageSize(list.type, count);
  let addLabel = LIBRARY_COPY.addTo(list.name);
  let accessibleLabel: string | undefined;
  if (card.view === "pinned") {
    addLabel = PASSAGES_COPY.addSpell(list.type);
    accessibleLabel = GRIMOIRE_OVERVIEW_COPY.addTo(list.type, list.name);
  }
  const add = (
    <Button
      ref={addRef}
      variant="link"
      icon="plus"
      size="sm"
      aria-label={accessibleLabel}
      aria-haspopup="dialog"
      onClick={onAdd}
    >
      {addLabel}
    </Button>
  );
  if (card.view === "pinned") {
    return (
      <PinnedPassageCard
        list={list}
        href={card.href}
        size={size}
        onPin={card.onPin}
        ref={sectionRef}
      >
        {children}
        <div className="-mx-1.5 flex flex-wrap items-center gap-x-1 border-line/50 border-t text-sm first:border-t-0">
          {add}
        </div>
      </PinnedPassageCard>
    );
  }
  return (
    <>
      <section
        ref={sectionRef}
        tabIndex={-1}
        aria-label={list.name}
        className={`min-w-0 px-3 pt-1 pb-2 ${card.className ?? ""}`}
      >
        {card.heading === true && (
          <h4 className="library-passage-heading font-heading font-semibold text-sm">
            {list.name}
            {list.type === "task" && (
              <>
                {LIBRARY_COPY.separator}
                {size}
              </>
            )}
          </h4>
        )}
        <ul className="min-w-0" aria-label={list.name}>
          {children}
        </ul>
      </section>
      {card.footer !== undefined && (
        <div className="order-last col-span-full flex flex-wrap items-center justify-between gap-x-2 border-line/35 border-t px-3 text-muted text-xs">
          {add}
          {card.footer}
        </div>
      )}
    </>
  );
}

// Overview and the Passage page share the spell groups and their dialogs.
function PassageSpells(props: PassageProps): JSX.Element {
  const { questId, list, contents, moveGrimoires, tallies, today, view } =
    props;
  const { type } = list;
  const isDate = type === "date";
  const preview = view === "preview";
  const showNumber = !(preview && props.heading === true);
  const pinned = view === "pinned" || preview;
  const sectionRef = useRef<HTMLElement>(null);
  const addRef = useRef<HTMLButtonElement>(null);
  const [pastOpen, setPastOpen] = useState(false);
  const [cadence, setCadence] = useState<Cadence>();
  const [itemDialog, setItemDialog] =
    useState<ComponentProps<typeof SpellDialog>["choice"]>();
  const [items, showCheck] = useOptimistic(contents, withCheck);
  const changes = usePassageChanges(questId);
  const { runOn, busy } = changes;
  const tallyCardOf = useTallyCards(questId, tallies, busy);
  let addCadence: Cadence | undefined;
  if (type === "task") {
    addCadence = cadence;
  }
  function add(draft: string): Promise<boolean> {
    if (contents.some((item) => sameText(item, draft))) {
      return Promise.resolve(false);
    }
    return runOn(
      list,
      {
        kind: "add",
        text: draft,
        ...(addCadence !== undefined && { cadence: addCadence }),
      },
      {
        status: PASSAGE_PAGE_COPY.added(draft, list.name),
      },
    );
  }
  const entry = useEntry(editorFor(type).validate, add);
  const { text, inputRef, clear } = entry;
  const savedDate = useCallback(
    ({ day }: DateDraft): void => {
      if (view === "page" && isDate && today !== undefined) {
        clear();
        if (isPast(day, today)) {
          setPastOpen(true);
        }
      }
    },
    [clear, isDate, today, view],
  );
  const {
    add: addDate,
    change: changeDate,
    move: moveDate,
    fresh,
    dialog: dateDialog,
  } = useDateDialogs({ list, contents, today, changes, onSaved: savedDate });
  let fallback: RefObject<HTMLElement | null> = inputRef;
  if (pinned) {
    fallback = addRef;
  }
  const { show: showMove, dialog: moveDialog } = useItemMove({
    questId,
    list,
    quests: moveGrimoires,
    changes,
    toDate: moveDate,
    fallback,
  });
  const run = useCallback(
    (change: SpellChange): Promise<boolean> => {
      if (!pinned || change.kind !== "check") {
        return runOn(list, change);
      }
      keepFocus(sectionRef.current, addRef.current ?? sectionRef.current);
      return runOn(list, change, {
        show: (): void => {
          showCheck(change);
        },
      });
    },
    [list, pinned, runOn, showCheck],
  );
  const place = useCallback(
    (id: string, before: string | undefined): Promise<boolean> => {
      const change = SPELL_CHANGE.safeParse({
        kind: "place",
        id,
        before,
      }).data;
      if (change === undefined) {
        return Promise.resolve(false);
      }
      return run(change);
    },
    [run],
  );
  const startAdding = useCallback((): void => {
    if (isDate) {
      addDate("", addRef.current);
    } else {
      setItemDialog({ kind: "add" });
    }
  }, [addDate, isDate]);
  const editItem = useCallback((item: Spell, opener: HTMLElement): void => {
    setItemDialog({ kind: "edit", item, opener });
  }, []);
  const closeItemDialog = useCallback((): void => {
    setItemDialog(undefined);
  }, []);
  let search = text.trim();
  if (props.view === "matches") {
    search = props.query;
  }
  let layout: "rows" | "cards" = "rows";
  if (type === "tally") {
    layout = "cards";
  }
  const row = useCallback(
    (item: Spell): JSX.Element => {
      let dated: DatedRow | undefined;
      let edit = editItem;
      if (isDate && today !== undefined && item.day !== null) {
        dated = {
          words: dayWords(item.day, today),
          fresh: fresh?.day === item.day && fresh.text === item.text,
        };
        edit = changeDate;
      }
      return (
        <SpellRow
          key={item.id}
          item={item}
          list={list}
          run={run}
          busy={busy}
          dated={dated}
          layout={layout}
          card={tallyCardOf(item)}
          match={search}
          compact={preview}
          showNumber={showNumber}
          showMove={showMove}
          onEdit={edit}
        />
      );
    },
    [
      busy,
      changeDate,
      editItem,
      fresh,
      isDate,
      layout,
      list,
      run,
      search,
      preview,
      showMove,
      showNumber,
      tallyCardOf,
      today,
    ],
  );
  const group = useCallback(
    (
      rows: readonly Spell[],
      label: string,
      reorder = false,
    ): JSX.Element | null => {
      if (rows.length === 0) {
        return null;
      }
      let onMove: typeof place | undefined;
      if (reorder && !isDate && search === "") {
        onMove = place;
      }
      return (
        <ReorderableList
          label={label}
          className={mergeClasses(
            "flex min-w-0 flex-col font-body text-base",
            layout === "rows" && "divide-y divide-line/40",
            layout === "cards" && "grid grid-cols-editable-cards gap-3",
            view === "pinned" && "py-1",
          )}
          layout={layout}
          onMove={onMove}
        >
          {rows.map(row)}
        </ReorderableList>
      );
    },
    [isDate, layout, place, row, search, view],
  );
  let body: JSX.Element | null;
  if (props.view === "pinned" || props.view === "preview") {
    const shown = shownItems(list, items, today);
    let spells: ReactNode;
    if (props.view === "pinned") {
      spells = <NoticeSlot>{group(shown, list.name, true)}</NoticeSlot>;
    } else {
      spells = shown.slice(0, PREVIEW_SPELLS).map(row);
    }
    body = (
      <PassageCardSpells
        card={props}
        count={shown.length}
        sectionRef={sectionRef}
        addRef={addRef}
        onAdd={startAdding}
      >
        {spells}
      </PassageCardSpells>
    );
  } else if (props.view === "matches") {
    const matchingIds = new Set(props.matches);
    body = group(
      contents.filter(({ id }) => matchingIds.has(id)),
      list.name,
    );
  } else {
    const found = contents.filter((item) => holds(item, search));
    body = (
      <>
        <PassageSearch
          type={type}
          name={list.name}
          entries={contents}
          found={found}
          entry={entry}
          search={search}
          addDate={addDate}
          cadence={addCadence}
          setCadence={setCadence}
          busy={busy}
        />
        <FolioDivider />
        <PassageSearchResults
          found={found}
          name={list.name}
          type={type}
          today={today}
          fresh={fresh}
          pastOpen={pastOpen}
          setPastOpen={setPastOpen}
          group={group}
          search={search}
        />
      </>
    );
  }
  return (
    <>
      {body}
      {itemDialog !== undefined && (
        <SpellDialog
          choice={itemDialog}
          list={list}
          contents={contents}
          run={runOn}
          fallback={fallback}
          onClose={closeItemDialog}
        />
      )}
      <ItemMoveDialog {...moveDialog} />
      <DateDialog {...dateDialog} />
    </>
  );
}

function EditablePassage(props: PassageProps): JSX.Element {
  const { list, contents, moveGrimoires, questId } = props;
  if (props.view !== "page") {
    return <PassageSpells {...props} />;
  }
  let count = contents.length;
  if (list.type === "task") {
    count = contents.filter(({ checkedOff }) => !checkedOff).length;
  }
  return (
    <PageWorkspace inset="quest">
      <PassageHeader
        title={list.name}
        count={GRIMOIRE_OVERVIEW_COPY.passageSize(list.type, count)}
        actions={
          <PassageSettings
            questId={questId}
            list={list}
            quests={moveGrimoires}
            count={contents.length}
          />
        }
      />
      {(list.type !== "date" || props.today !== undefined) && (
        <PassageSpells key={String(list.type === "date")} {...props} />
      )}
    </PageWorkspace>
  );
}

export { EditablePassage };
