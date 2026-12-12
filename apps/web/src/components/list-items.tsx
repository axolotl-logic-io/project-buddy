"use client";

import {
  type JSX,
  type KeyboardEvent,
  type MouseEvent,
  type SubmitEvent,
  type SyntheticEvent,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import { reportAsyncEventFailure } from "@/components/async-event.ts";
import { CadenceMenu, RepeatAction } from "@/components/cadence-menu.tsx";
import { useDateDialogs } from "@/components/date-dialogs.tsx";
import { DateLeaf } from "@/components/date-leaf.tsx";
import { dayWords } from "@/components/date-words.ts";
import type { DateDraft, DatedRow } from "@/components/dated.ts";
import {
  editorFor,
  type ListChanges,
  type TallyOf,
  useListChanges,
  useTallyCards,
} from "@/components/list-changes.ts";
import { holds, itemStreaks } from "@/components/list-filters.ts";
import { LocalTime } from "@/components/local-time.tsx";
import { type ItemMove, useItemMove } from "@/components/move-item-dialog.tsx";
import { ScrollEmpty, ScrollSection } from "@/components/scroll-heading.tsx";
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
  EditableListScope,
} from "@/components/ui/editable-list.tsx";
import type { SplitOptions } from "@/components/ui/editable-list-contract.ts";
import { FolioDivider } from "@/components/ui/folio-divider.tsx";
import { Alert, FormStatus } from "@/components/ui/form-message.tsx";
import { Icon } from "@/components/ui/icon.tsx";
import { TextLink } from "@/components/ui/typography.tsx";
import { useEntry } from "@/components/use-entry.ts";
import type { QuestId } from "@/ids.ts";
import { isPast, splitPast } from "@/lists/dates.ts";
import { sameText } from "@/lists/list.ts";
import {
  LIST_ITEM_CHANGE,
  type ListItemChange,
  SPLIT_PARTS,
} from "@/lists/list-item.ts";
import type { ListItem } from "@/lists/list-item-store.ts";
import type { MoveQuest } from "@/lists/list-move-choices.ts";
import { listPath } from "@/lists/list-path.ts";
import type { List } from "@/lists/list-store.ts";
import {
  CADENCES,
  type Cadence,
  type LocalDate,
  type StreakChain,
  type TaskHistory,
} from "@/streaks/streaks.ts";
import type { TallyQuest } from "@/tallies/tally.ts";
import { CADENCE_COPY } from "@/ui/copy/cadence.ts";
import { DATES_COPY } from "@/ui/copy/dates.ts";
import { LIST_ITEM_PAGE_COPY } from "@/ui/copy/list-item-page.ts";
import { LIST_PAGE_COPY } from "@/ui/copy/list-page.ts";
import { LISTS_COPY } from "@/ui/copy/lists.ts";

interface ListItemsProps {
  readonly questId: QuestId;
  readonly list: List;
  readonly contents: readonly ListItem[];
  readonly quests: readonly MoveQuest[];
  // The quest's check-off history, which gives recurring tasks' streaks.
  readonly history?: TaskHistory | undefined;
  // The quest's tallies, for a tally list's counter cards.
  readonly tallies?: TallyQuest | undefined;
  // The quest's today, which a list item moved into a Dates list starts
  // on.
  readonly today?: LocalDate | undefined;
}

type RunChange = (change: ListItemChange) => Promise<boolean>;

// Shows the last list change's feedback and its available Undo or Redo.
// Falls back to another change's status when there is no list feedback.
function ListChangeNotices({
  changes: { historyAction, busy, status, problem, link, arrived },
  other,
}: {
  readonly changes: ListChanges;
  readonly other?: string | undefined;
}): JSX.Element {
  const actionRef = useRef<HTMLButtonElement>(null);
  const statusRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (arrived === true) {
      actionRef.current?.focus();
    }
  }, [arrived]);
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
              <Button
                ref={actionRef}
                variant="secondary"
                onClick={reverse}
                disabled={busy}
              >
                {LISTS_COPY[historyAction.kind]}
              </Button>
            )}
            {link !== undefined && (
              <TextLink href={link.href}>{link.label}</TextLink>
            )}
          </>
        }
      >
        {status ?? other}
      </FormStatus>
      {problem !== undefined && <Alert>{problem}</Alert>}
    </>
  );
}

function ListItemRow({
  questId,
  item,
  standalone = false,
  list,
  showMove,
  run,
  busy,
  chain,
  card,
  note,
  match = "",
  dated,
  onEditItem,
}: Omit<
  ListItemsProps,
  "contents" | "questId" | "history" | "tallies" | "today" | "quests"
> & {
  readonly questId: QuestId;
  readonly item: ListItem;
  readonly standalone?: boolean;
  readonly run: RunChange;
  readonly busy: boolean;
  readonly chain?: StreakChain | undefined;
  readonly card?: TallyOf | undefined;
  // A short line under the text, such as a recurring task's streak.
  readonly note?: string | undefined;
  // Text being searched for, marked in the item's text.
  readonly match?: string;
  // A date's leaf and when it is.
  readonly dated?: DatedRow | undefined;
  readonly showMove?: ItemMove["show"] | undefined;
  readonly onEditItem?: (item: ListItem, opener: HTMLElement) => void;
}): JSX.Element {
  const { id, checkedOff } = item;
  const changeDate = dated?.change;
  const changeItemDate = useCallback(
    (opener: HTMLElement): void => {
      changeDate?.(item, opener);
    },
    [changeDate, item],
  );
  const showItemMove = useCallback(
    (opener: HTMLElement | null): void => {
      showMove?.(item, opener);
    },
    [item, showMove],
  );
  let move:
    | { readonly show: typeof showItemMove; readonly label: string }
    | undefined;
  if (showMove !== undefined) {
    move = { show: showItemMove, label: LISTS_COPY.move(list.type).menu };
  }
  const editItem = useCallback(
    (opener: HTMLElement): void => {
      onEditItem?.(item, opener);
    },
    [item, onEditItem],
  );
  let edit: typeof changeItemDate | undefined;
  if (changeDate !== undefined && standalone === false) {
    edit = changeItemDate;
  } else if (onEditItem !== undefined) {
    edit = editItem;
  }
  const openChange = useCallback(
    (event: MouseEvent<HTMLButtonElement>): void => {
      changeDate?.(item, event.currentTarget);
    },
    [changeDate, item],
  );
  const save = useCallback(
    (text: string): Promise<boolean> => run({ kind: "edit", id, text }),
    [id, run],
  );
  const remove = useCallback(async (): Promise<void> => {
    await run({ kind: "remove", id });
  }, [id, run]);
  const splitInto = useCallback(
    (texts: readonly string[]): Promise<boolean> =>
      run({ kind: "split", id, texts: [...texts] }),
    [id, run],
  );
  const toggle = useCallback(async (): Promise<void> => {
    await run({ kind: "check", id, checkedOff: !checkedOff });
  }, [id, run, checkedOff]);
  const oneOff = useCallback(async (): Promise<void> => {
    await run({ kind: "recurring", id, cadence: null });
  }, [id, run]);
  const repeat = useCallback(
    (cadence: Cadence): void => {
      reportAsyncEventFailure(run({ kind: "recurring", id, cadence }));
    },
    [id, run],
  );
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
  const makeOneOff = useCallback((): void => {
    reportAsyncEventFailure(oneOff());
  }, [oneOff]);
  const removeItem = useCallback((): void => {
    reportAsyncEventFailure(remove());
  }, [remove]);
  let textLink: Parameters<typeof EditableListRow>[0]["textLink"];
  if (standalone === false) {
    const label = LIST_ITEM_PAGE_COPY.link(item.text, item.noteCount ?? 0);
    textLink = {
      href: listPath({ questId, listId: list.id, itemId: id }),
      ...label,
    };
  }
  return (
    <EditableListRow
      id={id}
      text={item.text}
      editor={editorFor(list.type)}
      editLabel={LISTS_COPY.editListItem(list.type)}
      editInMenu={true}
      textLink={textLink}
      pageHeading={standalone}
      onEdit={edit}
      move={move}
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
      onSave={save}
      detail={
        <>
          {added}
          {when}
          {chain !== undefined && <Streak chain={chain} />}
          {note !== undefined && (
            <span className="text-muted text-xs">{note}</span>
          )}
          {card !== undefined && <TallyCard {...card} />}
        </>
      }
      badge={badge}
      leading={leading}
      split={split}
      match={match}
    >
      {list.type === "task" &&
        CADENCES.filter(
          (cadence) => !item.recurring || cadence !== item.cadence,
        ).map((cadence) => (
          <RepeatAction cadence={cadence} key={cadence} onRepeat={repeat} />
        ))}
      {list.type === "task" && item.recurring && (
        <MenuAction icon="repeat" onSelect={makeOneOff}>
          {LISTS_COPY.makeOneOff}
        </MenuAction>
      )}
    </EditableListRow>
  );
}

function Streak({ chain }: { readonly chain: StreakChain }): JSX.Element {
  return (
    <span className="flex flex-col gap-1">
      <span className="flex max-w-80 gap-0.5" aria-hidden="true">
        {Array.from({ length: chain.links }, (_, index) => index).map(
          (index) => {
            let mark = "today";
            if (index < chain.earned || chain.doneNow) {
              mark = "earned";
            }
            return (
              <span
                key={index}
                className="h-1.5 min-w-0.5 flex-1 rounded-full bg-line/25 [&[data-link=earned]]:bg-primary [&[data-link=today]]:border [&[data-link=today]]:border-primary [&[data-link=today]]:border-dashed [&[data-link=today]]:bg-transparent"
                data-link={mark}
              />
            );
          },
        )}
      </span>
      <span className="text-muted text-xs">{LISTS_COPY.streakNote(chain)}</span>
    </span>
  );
}

// All editable Scroll pages share one search and entry form. A Dates scroll
// asks for a day before adding, and groups its imprints by day.
function ListItems({
  questId,
  list,
  contents,
  quests,
  history,
  tallies,
  today,
}: ListItemsProps): JSX.Element {
  const hintId = useId();
  const pastHeadingId = useId();
  const listRef = useRef<HTMLDivElement>(null);
  const [pastOpen, setPastOpen] = useState(false);
  const isDate = list.type === "date";
  const changes = useListChanges(questId, { listId: list.id });
  const { addTo, runOn, busy } = changes;
  const [chosenCadence, setChosenCadence] = useState<Cadence>();
  let addCadence: Cadence | undefined;
  if (list.type === "task") {
    addCadence = chosenCadence;
  }
  const add = useCallback(
    (entry: string): Promise<boolean> =>
      addTo(list, contents, entry, {
        cadence: addCadence,
        status: LIST_PAGE_COPY.added(entry, list.name),
      }),
    [addCadence, addTo, contents, list],
  );
  const {
    text,
    problem,
    inputRef,
    change: changeText,
    submit,
    clear,
  } = useEntry(editorFor(list.type).validate, add);
  const savedDate = useCallback(
    ({ day }: DateDraft): void => {
      if (isDate && today !== undefined) {
        clear();
        if (isPast(day, today)) {
          setPastOpen(true);
        }
      }
    },
    [clear, isDate, today],
  );
  const dates = useDateDialogs({
    list,
    contents,
    today,
    changes,
    onSaved: savedDate,
  });
  const { fresh, add: addDate, change: changeDate } = dates;
  useEffect(() => {
    if (fresh !== undefined) {
      listRef.current
        ?.querySelector('.date-mark[data-fresh="true"]')
        ?.scrollIntoView({ block: "nearest" });
    }
  }, [fresh]);
  const tally = useTallyCards(questId, tallies, busy);
  const run = useCallback(
    (change: ListItemChange): Promise<boolean> => runOn(list, change),
    [runOn, list],
  );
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
  const togglePast = useCallback(
    (event: SyntheticEvent<HTMLDetailsElement>): void => {
      setPastOpen(event.currentTarget.open);
    },
    [],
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
  const clearOnEscape = useCallback(
    (event: KeyboardEvent<HTMLInputElement>): void => {
      if (event.key === "Escape" && text !== "") {
        event.preventDefault();
        clear();
      }
    },
    [clear, text],
  );
  const chains = itemStreaks(contents, history);
  const search = text.trim();
  const found = contents.filter((item) => holds(item, search));
  let datesByDay: ReturnType<typeof splitPast<ListItem>> | undefined;
  if (isDate && today !== undefined) {
    datesByDay = splitPast(found, today);
  }
  const open = found.filter(({ checkedOff }) => !checkedOff);
  const done = found.filter(({ checkedOff }) => checkedOff);
  const same = contents.find((item) => sameText(item, search));
  let hint = LIST_PAGE_COPY.hint(list.type, addCadence);
  if (isDate) {
    ({ hint } = DATES_COPY);
    if (search !== "") {
      hint = DATES_COPY.matches(found.length, search);
    }
  } else if (same !== undefined) {
    hint = LIST_PAGE_COPY.already(same.text, same.checkedOff);
  } else if (search !== "") {
    hint = LIST_PAGE_COPY.matches(list.type, found.length, search, addCadence);
  }
  let hintClass = "text-muted";
  if (problem !== undefined) {
    hint = problem;
    hintClass = "font-medium text-danger";
  }
  // Moving an item among some of them would leave the hidden ones out of
  // place, so the open items reorder only while nothing is searched for.
  let move: typeof place | undefined;
  if (search === "") {
    move = place;
  }
  const itemMove = useItemMove({
    questId,
    list,
    quests,
    changes,
    toDate: dates.move,
    fallback: inputRef,
  });
  function row(item: ListItem): JSX.Element {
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
        questId={questId}
        item={item}
        chain={chains.get(item.taskNumber ?? 0)}
        dated={dated}
        card={tally.cardOf(item)}
        list={list}
        run={run}
        busy={busy}
        match={search}
        showMove={itemMove.show}
      />
    );
  }
  let layout: "rows" | "cards" = "rows";
  if (list.type === "tally") {
    layout = "cards";
  }
  const field = LIST_PAGE_COPY.searchIn(list.type, list.name);
  return (
    <EditableListScope blocked={busy}>
      <AddBox aria-label={field} onSubmit={submitEntry}>
        <AddBoxRow icon="search" cadence={list.type === "task"}>
          <AddBoxField
            ref={inputRef}
            type="search"
            aria-label={field}
            aria-describedby={hintId}
            aria-invalid={problem !== undefined || undefined}
            placeholder={LIST_PAGE_COPY.search(list.type)}
            value={text}
            onChange={changeText}
            onKeyDown={clearOnEscape}
          />
          {list.type === "task" && (
            <CadenceMenu
              inAddBox={true}
              cadence={addCadence}
              onChange={setChosenCadence}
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
        <ListChangeNotices changes={changes} other={tally.status} />
        {tally.problem !== undefined && <Alert>{tally.problem}</Alert>}
      </AddBox>
      <FolioDivider />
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
              <EditableList label={DATES_COPY.past}>
                {datesByDay.past.map(row)}
              </EditableList>
            </details>
          )}
          {datesByDay.coming.length > 0 && (
            <EditableList label={list.name}>
              {datesByDay.coming.map(row)}
            </EditableList>
          )}
        </div>
      )}
      {!isDate && open.length > 0 && (
        <EditableList label={list.name} layout={layout} onMove={move}>
          {open.map(row)}
        </EditableList>
      )}
      {found.length === 0 && search !== "" && (
        <ScrollEmpty>{LIST_PAGE_COPY.noMatch(list.type, search)}</ScrollEmpty>
      )}
      {!isDate && done.length > 0 && (
        <ScrollSection title={LISTS_COPY.done} count={done.length}>
          <EditableList label={LISTS_COPY.done}>{done.map(row)}</EditableList>
        </ScrollSection>
      )}
      {itemMove.dialog}
      {dates.dialog}
    </EditableListScope>
  );
}

export { ListChangeNotices, ListItemRow, ListItems };
