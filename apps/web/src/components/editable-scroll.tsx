"use client";

import type { Route } from "next";
import {
  type ComponentProps,
  type JSX,
  type KeyboardEvent,
  type MouseEvent,
  type RefObject,
  type SubmitEvent,
  type SyntheticEvent,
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
import { DateLeaf } from "@/components/date-leaf.tsx";
import { dayWords } from "@/components/date-words.ts";
import type { DateDraft, DatedRow } from "@/components/dated.ts";
import type { PinChanger } from "@/components/folio-list.ts";
import { ListItemDialog } from "@/components/imprint-composer.tsx";
import { keepFocus } from "@/components/keep-focus.ts";
import {
  editorFor,
  type ListChanges,
  type TallyOf,
  useListChanges,
  useTallyCards,
} from "@/components/list-changes.ts";
import { holds, shownItems } from "@/components/list-filters.ts";
import { LocalTime } from "@/components/local-time.tsx";
import { type ItemMove, useItemMove } from "@/components/move-item-dialog.tsx";
import { PinnedListCard } from "@/components/pinned-list-card.tsx";
import {
  ScrollEmpty,
  ScrollHeader,
  ScrollSection,
} from "@/components/scroll-heading.tsx";
import { ScrollSettings } from "@/components/scroll-settings.tsx";
import { TallyCard } from "@/components/tally-card.tsx";
import { MenuAction } from "@/components/ui/actions-menu.tsx";
import {
  AddBox,
  AddBoxField,
  AddBoxHint,
  AddBoxRow,
} from "@/components/ui/add-box.tsx";
import { Button } from "@/components/ui/button.tsx";
import {
  EditableList,
  EditableListRow,
} from "@/components/ui/editable-list.tsx";
import type { SplitOptions } from "@/components/ui/editable-list-contract.ts";
import { FolioDivider } from "@/components/ui/folio-divider.tsx";
import { Alert, FormStatus } from "@/components/ui/form-message.tsx";
import { Icon } from "@/components/ui/icon.tsx";
import { NoticeSlot } from "@/components/ui/notice-slot.tsx";
import { PageWorkspace } from "@/components/ui/page-workspace.tsx";
import { TextLink } from "@/components/ui/typography.tsx";
import { useEntry } from "@/components/use-entry.ts";
import type { QuestId } from "@/ids.ts";
import { isPast, splitPast } from "@/lists/dates.ts";
import { sameText } from "@/lists/list.ts";
import {
  LIST_ITEM_CHANGE,
  type ListItemChange,
  type ListItemId,
  SPLIT_PARTS,
} from "@/lists/list-item.ts";
import type { ListItem } from "@/lists/list-item-store.ts";
import type { MoveQuest } from "@/lists/list-move-choices.ts";
import type { List } from "@/lists/list-store.ts";
import type { Cadence, LocalDate } from "@/streaks/streaks.ts";
import type { TallyQuest } from "@/tallies/tally.ts";
import { CADENCE_COPY } from "@/ui/copy/cadence.ts";
import { DATES_COPY } from "@/ui/copy/dates.ts";
import { LIST_PAGE_COPY } from "@/ui/copy/list-page.ts";
import { LISTS_COPY } from "@/ui/copy/lists.ts";
import { QUEST_OVERVIEW_COPY } from "@/ui/copy/quest-overview.ts";

interface ScrollData {
  readonly questId: QuestId;
  readonly list: List;
  readonly contents: readonly ListItem[];
  readonly moveQuests: readonly MoveQuest[];
  readonly tallies?: TallyQuest | undefined;
  readonly today?: LocalDate | undefined;
}

type ScrollView =
  | { readonly view: "page" }
  | {
      readonly view: "pinned";
      readonly href: Route;
      readonly onPin: PinChanger;
    };

type ScrollProps = ScrollData & ScrollView;

function withCheck(
  items: readonly ListItem[],
  { id, checkedOff }: { readonly id: ListItemId; readonly checkedOff: boolean },
): readonly ListItem[] {
  return items.map((item) => {
    if (item.id === id) {
      return { ...item, checkedOff };
    }
    return item;
  });
}

function sizeOf(list: List, items: readonly ListItem[]): string {
  return QUEST_OVERVIEW_COPY.listSize(list.type, {
    total: items.length,
    open: items.filter(({ checkedOff }) => !checkedOff).length,
  });
}

type RunChange = (change: ListItemChange) => Promise<boolean>;

// Shows the last list change's feedback and its available Undo or Redo.
// Falls back to another change's status when there is no list feedback.
function ListChangeNotices({
  changes: { historyAction, busy, status, problem, link },
  tally,
}: {
  readonly changes: ListChanges;
  readonly tally: Pick<ReturnType<typeof useTallyCards>, "status" | "problem">;
}): JSX.Element {
  const statusRef = useRef<HTMLDivElement>(null);
  const reverse = useCallback((): void => {
    statusRef.current?.focus({ preventScroll: true });
    reportAsyncEventFailure(historyAction?.run());
  }, [historyAction]);
  return (
    <>
      <FormStatus
        ref={statusRef}
        tabIndex={-1}
        actions={
          <>
            {historyAction !== undefined && (
              <Button variant="secondary" onClick={reverse} disabled={busy}>
                {LISTS_COPY[historyAction.kind]}
              </Button>
            )}
            {link !== undefined && (
              <TextLink href={link.href}>{link.label}</TextLink>
            )}
          </>
        }
      >
        {status ?? tally.status}
      </FormStatus>
      {problem !== undefined && <Alert>{problem}</Alert>}
      {tally.problem !== undefined && <Alert>{tally.problem}</Alert>}
    </>
  );
}

function ListItemRow({
  item,
  list,
  showMove,
  run,
  busy,
  card,
  match = "",
  dated,
  onEditItem,
}: {
  readonly item: ListItem;
  readonly list: List;
  readonly run: RunChange;
  readonly busy: boolean;
  readonly card?: TallyOf | undefined;
  // Text being searched for, marked in the item's text.
  readonly match?: string;
  // A date's leaf and when it is.
  readonly dated?: DatedRow | undefined;
  readonly showMove: ItemMove["show"];
  readonly onEditItem: (item: ListItem, opener: HTMLElement) => void;
}): JSX.Element {
  const { id, checkedOff } = item;
  const edit = dated?.change ?? onEditItem;
  const showItemMove = useCallback(
    (opener: HTMLElement | null): void => {
      showMove(item, opener);
    },
    [item, showMove],
  );
  const editItem = useCallback(
    (opener: HTMLElement): void => {
      edit(item, opener);
    },
    [edit, item],
  );
  const openChange = useCallback(
    (event: MouseEvent<HTMLButtonElement>): void => {
      editItem(event.currentTarget);
    },
    [editItem],
  );
  const removeItem = useCallback((): void => {
    reportAsyncEventFailure(run({ kind: "remove", id }));
  }, [id, run]);
  const splitInto = useCallback(
    (texts: readonly string[]): Promise<boolean> =>
      run({ kind: "split", id, texts: [...texts] }),
    [id, run],
  );
  const toggle = useCallback(async (): Promise<void> => {
    await run({ kind: "check", id, checkedOff: !checkedOff });
  }, [id, run, checkedOff]);
  let badge: JSX.Element | undefined;
  if (item.recurring) {
    badge = (
      <span role="img" aria-label={CADENCE_COPY.repeats(item.cadence)}>
        <Icon name="repeat" />
      </span>
    );
  }
  let checked: boolean | undefined;
  let toggleLabel: string = LISTS_COPY.checkOff;
  let menuLabel: string | undefined;
  let leading: JSX.Element | undefined;
  let added: JSX.Element | undefined;
  // A checked-off task can't be split.
  let split: SplitOptions | undefined;
  if (!checkedOff) {
    const copy = LISTS_COPY.split(list.type);
    split = {
      label: copy.title,
      copy,
      maxParts: SPLIT_PARTS.max,
      onSplit: splitInto,
    };
  }
  if (list.type === "task") {
    checked = checkedOff;
  }
  if (checkedOff) {
    ({ uncheck: toggleLabel } = LISTS_COPY);
  }
  if (item.taskNumber !== null) {
    menuLabel = LISTS_COPY.taskNumber(item.taskNumber);
  }
  if (list.type === "quick-note") {
    added = (
      <span className="block text-muted text-xs">
        <LocalTime dateTime={item.createdAt} detail="day" />
      </span>
    );
  }
  let when: JSX.Element | undefined;
  if (dated !== undefined) {
    const { words } = dated;
    leading = (
      <span
        className="date-mark"
        data-today={words.today}
        data-past={words.past}
        data-fresh={dated.fresh}
      >
        <button
          type="button"
          className="grid min-h-(--target-size) min-w-(--target-size) cursor-pointer place-items-center rounded-control disabled:cursor-not-allowed"
          aria-label={DATES_COPY.changeDay(item.text, words.name)}
          title={DATES_COPY.dialog.changeTitle}
          disabled={busy}
          onClick={openChange}
        >
          <DateLeaf words={words} />
        </button>
      </span>
    );
    when = <span className="block text-muted text-xs">{words.when}</span>;
  }
  return (
    <EditableListRow
      id={id}
      text={item.text}
      editor={editorFor(list.type)}
      editLabel={LISTS_COPY.editListItem(list.type)}
      onEdit={editItem}
      move={{ show: showItemMove, label: LISTS_COPY.move(list.type).menu }}
      afterMove={
        <MenuAction icon="trash" onSelect={removeItem}>
          {LISTS_COPY.removeListItem(list.type)}
        </MenuAction>
      }
      actionsLabel={LISTS_COPY.actions(list.type)}
      menuLabel={menuLabel}
      checked={checked}
      toggleLabel={toggleLabel}
      onToggle={toggle}
      disabled={busy}
      detail={
        <>
          {added}
          {when}
          {card !== undefined && <TallyCard {...card} />}
        </>
      }
      badge={badge}
      leading={leading}
      split={split}
      match={match}
    />
  );
}

type ImprintGroup = (
  items: readonly ListItem[],
  label: string,
  reorder?: boolean,
) => JSX.Element | null;

function ScrollSearch({
  type,
  name,
  entries,
  found,
  text,
  search,
  problem,
  inputRef,
  changeText,
  clearOnEscape,
  submitEntry,
  cadence,
  setCadence,
  busy,
  notices,
}: {
  readonly type: List["type"];
  readonly name: string;
  readonly entries: readonly ListItem[];
  readonly found: readonly ListItem[];
  readonly text: string;
  readonly search: string;
  readonly problem: string | undefined;
  readonly inputRef: ReturnType<typeof useEntry>["inputRef"];
  readonly changeText: ReturnType<typeof useEntry>["change"];
  readonly clearOnEscape: (event: KeyboardEvent<HTMLInputElement>) => void;
  readonly submitEntry: (event: SubmitEvent<HTMLFormElement>) => void;
  readonly cadence: Cadence | undefined;
  readonly setCadence: (value: Cadence | undefined) => void;
  readonly busy: boolean;
  readonly notices: JSX.Element;
}): JSX.Element {
  const hintId = useId();
  const isDate = type === "date";
  const same = entries.find((item) => sameText(item, search));
  let hint = LIST_PAGE_COPY.hint(type, cadence);
  if (isDate) {
    ({ hint } = DATES_COPY);
    if (search !== "") {
      hint = DATES_COPY.matches(found.length, search);
    }
  } else if (same !== undefined) {
    hint = LIST_PAGE_COPY.already(same.text, same.checkedOff);
  } else if (search !== "") {
    hint = LIST_PAGE_COPY.matches(type, found.length, search, cadence);
  }
  let hintClass = "text-muted";
  if (problem !== undefined) {
    hint = problem;
    hintClass = "font-medium text-danger";
  }
  const field = LIST_PAGE_COPY.searchIn(type, name);
  return (
    <AddBox aria-label={field} onSubmit={submitEntry}>
      <AddBoxRow icon="search" cadence={type === "task"}>
        <AddBoxField
          ref={inputRef}
          type="search"
          aria-label={field}
          aria-describedby={hintId}
          aria-invalid={problem !== undefined || undefined}
          placeholder={LIST_PAGE_COPY.search(type)}
          value={text}
          onChange={changeText}
          onKeyDown={clearOnEscape}
        />
        {type === "task" && (
          <CadenceMenu
            inAddBox={true}
            cadence={cadence}
            onChange={setCadence}
            inputRef={inputRef}
            disabled={busy}
          />
        )}
        <Button type="submit" disabled={busy}>
          {LIST_PAGE_COPY.add}
        </Button>
      </AddBoxRow>
      <AddBoxHint id={hintId} className={hintClass} aria-live="polite">
        {hint}
      </AddBoxHint>
      {notices}
    </AddBox>
  );
}

function ScrollSearchResults({
  found,
  name,
  type,
  today,
  fresh,
  pastOpen,
  setPastOpen,
  group,
  search,
}: {
  readonly found: readonly ListItem[];
  readonly name: string;
  readonly type: List["type"];
  readonly today: LocalDate | undefined;
  readonly fresh: ReturnType<typeof useDateDialogs>["fresh"];
  readonly pastOpen: boolean;
  readonly setPastOpen: (value: boolean) => void;
  readonly group: ImprintGroup;
  readonly search: string;
}): JSX.Element {
  const listRef = useRef<HTMLDivElement>(null);
  const pastHeadingId = useId();
  useEffect(() => {
    if (fresh !== undefined) {
      listRef.current
        ?.querySelector('.date-mark[data-fresh="true"]')
        ?.scrollIntoView({ block: "nearest" });
    }
  }, [fresh]);
  const togglePast = useCallback(
    (event: SyntheticEvent<HTMLDetailsElement>): void => {
      setPastOpen(event.currentTarget.open);
    },
    [setPastOpen],
  );
  const isDate = type === "date";
  let datesByDay: ReturnType<typeof splitPast<ListItem>> | undefined;
  if (isDate && today !== undefined) {
    datesByDay = splitPast(found, today);
  }
  const open = found.filter(({ checkedOff }) => !checkedOff);
  const done = found.filter(({ checkedOff }) => checkedOff);
  return (
    <>
      {datesByDay !== undefined && (
        <div ref={listRef} className="date-list">
          {datesByDay.past.length > 0 && (
            <details
              aria-labelledby={pastHeadingId}
              className="date-past group/past mb-1 border-line/60 border-b border-dashed pb-1"
              open={pastOpen}
              onToggle={togglePast}
            >
              <summary
                className="flex min-h-(--target-size) cursor-pointer list-none items-center gap-1.5 rounded-control px-2.5 font-semibold text-muted text-sm hover:text-foreground [&::-webkit-details-marker]:hidden"
                id={pastHeadingId}
              >
                <Icon
                  className="group-open/past:rotate-90 motion-safe:transition-transform"
                  name="chevron-right"
                />
                {DATES_COPY.pastCount(datesByDay.past.length)}
              </summary>
              {group(datesByDay.past, DATES_COPY.past)}
            </details>
          )}
          {group(datesByDay.coming, name)}
        </div>
      )}
      {!isDate && group(open, name, true)}
      {found.length === 0 && search !== "" && (
        <ScrollEmpty>{LIST_PAGE_COPY.noMatch(type, search)}</ScrollEmpty>
      )}
      {!isDate && done.length > 0 && (
        <ScrollSection title={LISTS_COPY.done} count={done.length}>
          {group(done, LISTS_COPY.done)}
        </ScrollSection>
      )}
    </>
  );
}

// Overview and the Scroll page share the imprint groups and their dialogs.
function ScrollImprints(props: ScrollProps): JSX.Element {
  const { questId, list, contents, moveQuests, tallies, today, view } = props;
  const { type } = list;
  const isDate = type === "date";
  const pinned = view === "pinned";
  const sectionRef = useRef<HTMLElement>(null);
  const addRef = useRef<HTMLButtonElement>(null);
  const [pastOpen, setPastOpen] = useState(false);
  const [cadence, setCadence] = useState<Cadence>();
  const [itemDialog, setItemDialog] =
    useState<ComponentProps<typeof ListItemDialog>["choice"]>();
  const [items, showCheck] = useOptimistic(contents, withCheck);
  const changes = useListChanges(questId);
  const { runOn, busy } = changes;
  const tally = useTallyCards(questId, tallies, busy);
  let addCadence: Cadence | undefined;
  if (type === "task") {
    addCadence = cadence;
  }
  const add = useCallback(
    (entry: string): Promise<boolean> => {
      if (contents.some((item) => sameText(item, entry))) {
        return Promise.resolve(false);
      }
      return runOn(
        list,
        {
          kind: "add",
          text: entry,
          ...(addCadence !== undefined && { cadence: addCadence }),
        },
        {
          status: LIST_PAGE_COPY.added(entry, list.name),
        },
      );
    },
    [addCadence, contents, list, runOn],
  );
  const {
    text,
    problem,
    inputRef,
    change: changeText,
    submit,
    clear,
  } = useEntry(editorFor(type).validate, add);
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
    quests: moveQuests,
    changes,
    toDate: moveDate,
    fallback,
  });
  const run = useCallback(
    (change: ListItemChange): Promise<boolean> => {
      if (!pinned || change.kind !== "check") {
        return runOn(list, change);
      }
      const item = items.find(({ id }) => id === change.id);
      if (item?.recurring === false) {
        keepFocus(sectionRef.current, addRef.current);
      }
      return runOn(list, change, {
        show: (): void => {
          showCheck(change);
        },
      });
    },
    [items, list, pinned, runOn, showCheck],
  );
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
  const editItem = useCallback((item: ListItem, opener: HTMLElement): void => {
    setItemDialog({ kind: "edit", item, opener });
  }, []);
  const closeItemDialog = useCallback((): void => {
    setItemDialog(undefined);
  }, []);
  const submitEntry = useCallback(
    (event: SubmitEvent<HTMLFormElement>): void => {
      if (isDate) {
        event.preventDefault();
        addDate(text.trim(), inputRef.current);
      } else {
        reportAsyncEventFailure(submit(event));
      }
    },
    [addDate, inputRef, isDate, submit, text],
  );
  const clearOnEscape = useCallback(
    (event: KeyboardEvent<HTMLInputElement>): void => {
      if (event.key === "Escape" && text !== "") {
        event.preventDefault();
        clear();
      }
    },
    [clear, text],
  );
  const search = text.trim();
  let layout: "rows" | "cards" = "rows";
  if (type === "tally") {
    layout = "cards";
  }
  const row = useCallback(
    (item: ListItem): JSX.Element => {
      let dated: DatedRow | undefined;
      if (isDate && today !== undefined && item.day !== null) {
        dated = {
          words: dayWords(item.day, today),
          fresh: fresh?.day === item.day && fresh.text === item.text,
          change: changeDate,
        };
      }
      return (
        <ListItemRow
          key={item.id}
          item={item}
          list={list}
          run={run}
          busy={busy}
          dated={dated}
          card={tally.cardOf(item)}
          match={search}
          showMove={showMove}
          onEditItem={editItem}
        />
      );
    },
    [
      busy,
      changeDate,
      editItem,
      fresh,
      isDate,
      list,
      run,
      search,
      showMove,
      tally,
      today,
    ],
  );
  const group = useCallback(
    (
      rows: readonly ListItem[],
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
        <EditableList label={label} layout={layout} onMove={onMove}>
          {rows.map(row)}
        </EditableList>
      );
    },
    [isDate, layout, place, row, search],
  );
  const notices = <ListChangeNotices changes={changes} tally={tally} />;
  let body: JSX.Element;
  if (props.view === "pinned") {
    const shown = shownItems(list, items, today);
    body = (
      <PinnedListCard
        list={list}
        href={props.href}
        size={sizeOf(list, shown)}
        onPin={props.onPin}
        ref={sectionRef}
      >
        <NoticeSlot>
          {group(shown, list.name, true)}
          {notices}
        </NoticeSlot>
        <div className="-mx-1.5 flex flex-wrap items-center gap-x-1 border-line/50 border-t text-sm [.pinned-head+&]:border-t-0">
          <Button
            ref={addRef}
            variant="quiet"
            className="shrink-0 gap-1.5 px-2 font-normal text-primary text-sm underline decoration-1 underline-offset-4"
            aria-label={QUEST_OVERVIEW_COPY.addTo(type, list.name)}
            aria-haspopup="dialog"
            onClick={startAdding}
          >
            <Icon name="plus" />
            {LISTS_COPY.addListItem(type)}
          </Button>
        </div>
      </PinnedListCard>
    );
  } else {
    const found = contents.filter((item) => holds(item, search));
    body = (
      <>
        <ScrollSearch
          type={type}
          name={list.name}
          entries={contents}
          found={found}
          text={text}
          search={search}
          problem={problem}
          inputRef={inputRef}
          changeText={changeText}
          clearOnEscape={clearOnEscape}
          submitEntry={submitEntry}
          cadence={addCadence}
          setCadence={setCadence}
          busy={busy}
          notices={notices}
        />
        <FolioDivider />
        <ScrollSearchResults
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
        <ListItemDialog
          choice={itemDialog}
          list={list}
          contents={contents}
          run={runOn}
          fallback={fallback}
          onClose={closeItemDialog}
        />
      )}
      {moveDialog}
      {dateDialog}
    </>
  );
}

function EditableScroll(props: ScrollProps): JSX.Element {
  const { list, contents, moveQuests, questId } = props;
  if (props.view === "pinned") {
    return <ScrollImprints {...props} />;
  }
  return (
    <PageWorkspace inset="quest" className="list-page">
      <ScrollHeader
        title={list.name}
        count={sizeOf(list, contents)}
        actions={
          <ScrollSettings
            questId={questId}
            list={list}
            quests={moveQuests}
            count={contents.length}
          />
        }
      />
      {(list.type !== "date" || props.today !== undefined) && (
        <ScrollImprints key={String(list.type === "date")} {...props} />
      )}
    </PageWorkspace>
  );
}

export { EditableScroll };
