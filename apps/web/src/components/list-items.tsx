"use client";

import Link from "next/link";
import {
  type JSX,
  type KeyboardEvent,
  type MouseEvent,
  type SubmitEvent,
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
import type { DatedRow } from "@/components/dated.ts";
import { FolioDivider } from "@/components/folio-divider.tsx";
import {
  editorFor,
  type ListChanges,
  type TallyOf,
  useListChanges,
  useTallyCards,
} from "@/components/list-changes.ts";
import { holds } from "@/components/list-filters.ts";
import { LocalTime } from "@/components/local-time.tsx";
import { type ItemMove, useItemMove } from "@/components/move-item-dialog.tsx";
import { TallyCard } from "@/components/tally-card.tsx";
import { MenuAction } from "@/components/ui/actions-menu.tsx";
import { Button } from "@/components/ui/button.tsx";
import {
  EditableList,
  EditableListRow,
  EditableListScope,
} from "@/components/ui/editable-list.tsx";
import type { SplitOptions } from "@/components/ui/editable-list-contract.ts";
import { Alert, FormStatus } from "@/components/ui/form-message.tsx";
import { Icon } from "@/components/ui/icon.tsx";
import { useEntry } from "@/components/use-entry.ts";
import type { QuestId } from "@/ids.ts";
import { sameText } from "@/lists/list.ts";
import {
  LIST_ITEM_CHANGE,
  type ListItemChange,
  type ListItemId,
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
  streakChains,
  type TaskHistory,
} from "@/streaks/streaks.ts";
import type { TallyQuest } from "@/tallies/tally.ts";
import { CADENCE_COPY } from "@/ui/copy/cadence.ts";
import { formatCount } from "@/ui/copy/count.ts";
import { DATES_COPY } from "@/ui/copy/dates.ts";
import { LIST_ITEM_PAGE_COPY } from "@/ui/copy/list-item-page.ts";
import { LIST_PAGE_COPY } from "@/ui/copy/list-page.ts";
import { LISTS_COPY } from "@/ui/copy/lists.ts";
import { QUEST_SIDEBAR_COPY } from "@/ui/copy/quest-sidebar.ts";

interface ListItemsProps {
  readonly questId: QuestId;
  readonly list: List;
  readonly contents: readonly ListItem[];
  readonly quests: readonly MoveQuest[];
  // The quest's check-off history, which gives recurring tasks' streaks.
  readonly history?: TaskHistory | undefined;
  // The quest's tallies, for a tally list's counter cards.
  readonly tallies?: TallyQuest | undefined;
  // The quest's next task, marked before its text.
  readonly next?: ListItemId | undefined;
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
              <Link className="text-link" href={link.href}>
                {link.label}
              </Link>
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
  next = false,
  match = "",
  dated,
  onEditItem,
}: Omit<
  ListItemsProps,
  "contents" | "questId" | "history" | "tallies" | "next" | "today" | "quests"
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
  // Whether the item is the quest's next task, marked before its text.
  readonly next?: boolean;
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
      <span className="item-added">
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
          className="date-leaf-button"
          aria-label={DATES_COPY.changeDay(item.text, words.name)}
          title={DATES_COPY.dialog.changeTitle}
          disabled={busy}
          onClick={openChange}
        >
          <DateLeaf words={words} />
        </button>
      </span>
    );
    when = <span className="date-when">{words.when}</span>;
  }
  if (next === true) {
    leading = (
      <span
        className="next-task-mark"
        role="img"
        aria-label={QUEST_SIDEBAR_COPY.nextTask}
      />
    );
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
          {note !== undefined && <span className="streak-note">{note}</span>}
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
    <span className="streak-chain">
      <span className="streak-links" aria-hidden="true">
        {Array.from({ length: chain.links }, (_, index) => index).map(
          (index) => {
            let mark = "today";
            if (index < chain.earned || chain.doneNow) {
              mark = "earned";
            }
            return (
              <span key={index} className="streak-link" data-link={mark} />
            );
          },
        )}
      </span>
      <span className="streak-note">{LISTS_COPY.streakNote(chain)}</span>
    </span>
  );
}

function nothingAfterDate(): void {
  // The date dialog saves the status in the list's notices.
}

// A list's items on its page: a box that searches them and adds to them,
// the open items, which can be reordered, then those checked off, under
// Done. Typing in the box shows only the items that hold the text; Enter
// adds it as a new item, unless an item has that text already.
function ListItems({
  questId,
  list,
  contents,
  quests,
  history,
  tallies,
  next,
  today,
}: ListItemsProps): JSX.Element {
  const hintId = useId();
  const doneId = useId();
  const changes = useListChanges(questId, { listId: list.id });
  const { addTo, runOn, busy } = changes;
  const [chosenCadence, setChosenCadence] = useState<Cadence>();
  let addCadence: Cadence | undefined;
  if (list.type === "task") {
    addCadence = chosenCadence;
  }
  const dates = useDateDialogs({
    list,
    contents,
    today,
    changes,
    onSaved: nothingAfterDate,
  });
  const tally = useTallyCards(questId, tallies, busy);
  const listName = list.name;
  const run = useCallback(
    (listChange: ListItemChange): Promise<boolean> => runOn(list, listChange),
    [runOn, list],
  );
  const add = useCallback(
    (entry: string): Promise<boolean> =>
      addTo(list, contents, entry, {
        cadence: addCadence,
        status: LIST_PAGE_COPY.added(entry, listName),
      }),
    [addCadence, addTo, contents, list, listName],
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
  const { validate } = editorFor(list.type);
  const { text, problem, inputRef, change, submit, clear } = useEntry(
    validate,
    add,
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
  let chains: ReturnType<typeof streakChains> = new Map();
  if (history !== undefined) {
    chains = streakChains(
      history,
      contents.flatMap(
        ({
          taskNumber,
          text: task,
          checkedOff,
          recurring,
          cadence,
          createdAt,
        }) => {
          if (taskNumber === null || !recurring) {
            return [];
          }
          return [
            {
              number: taskNumber,
              text: task,
              cadence,
              done: checkedOff,
              createdAt,
            },
          ];
        },
      ),
    );
  }
  const search = text.trim();
  const found = contents.filter((item) => holds(item, search));
  const open = found.filter(({ checkedOff }) => !checkedOff);
  const done = found.filter(({ checkedOff }) => checkedOff);
  const same = contents.find((item) => sameText(item, search));
  let hint = LIST_PAGE_COPY.hint(list.type, addCadence);
  if (same !== undefined) {
    hint = LIST_PAGE_COPY.already(same.text, same.checkedOff);
  } else if (search !== "") {
    hint = LIST_PAGE_COPY.matches(list.type, found.length, search, addCadence);
  }
  let hintClass = "add-box-hint";
  if (problem !== undefined) {
    hint = problem;
    hintClass = "add-box-hint error-text";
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
    const chain = chains.get(item.taskNumber ?? 0);
    return (
      <ListItemRow
        key={item.id}
        questId={questId}
        item={item}
        chain={chain}
        card={tally.cardOf(item)}
        list={list}
        run={run}
        busy={busy}
        next={item.id === next}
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
  const submitEntry = useCallback(
    (event: SubmitEvent<HTMLFormElement>): void => {
      reportAsyncEventFailure(submit(event));
    },
    [submit],
  );
  return (
    <EditableListScope blocked={busy}>
      <form className="add-box" aria-label={field} onSubmit={submitEntry}>
        <div className="add-box-row">
          <Icon name="search" />
          <input
            ref={inputRef}
            type="search"
            className="add-box-field"
            aria-label={field}
            aria-describedby={hintId}
            aria-invalid={problem !== undefined}
            placeholder={LIST_PAGE_COPY.search(list.type)}
            value={text}
            onChange={change}
            onKeyDown={clearOnEscape}
          />
          {list.type === "task" && (
            <CadenceMenu
              cadence={addCadence}
              onChange={setChosenCadence}
              inputRef={inputRef}
              disabled={busy}
            />
          )}
          <Button type="submit" disabled={busy}>
            {LIST_PAGE_COPY.add}
          </Button>
        </div>
        <p id={hintId} className={hintClass} aria-live="polite">
          {hint}
        </p>
        <ListChangeNotices changes={changes} other={tally.status} />
        {tally.problem !== undefined && <Alert>{tally.problem}</Alert>}
      </form>
      <FolioDivider />
      {open.length > 0 && (
        <EditableList label={list.name} layout={layout} onMove={move}>
          {open.map(row)}
        </EditableList>
      )}
      {found.length === 0 && search !== "" && (
        <p className="list-page-empty">
          {LIST_PAGE_COPY.noMatch(list.type, search)}
        </p>
      )}
      {done.length > 0 && (
        <>
          <FolioDivider />
          <section aria-labelledby={doneId} className="list-page-done">
            <h3 id={doneId} className="list-page-done-head">
              {LISTS_COPY.done}
              <span className="list-section-size">
                <span aria-hidden={true} className="list-section-dot" />{" "}
                {formatCount(done.length)}
              </span>
            </h3>
            <EditableList label={LISTS_COPY.done}>{done.map(row)}</EditableList>
          </section>
        </>
      )}
      {itemMove.dialog}
      {dates.dialog}
    </EditableListScope>
  );
}

export { ListChangeNotices, ListItemRow, ListItems };
