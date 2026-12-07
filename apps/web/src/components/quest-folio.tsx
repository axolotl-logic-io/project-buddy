"use client";

import {
  type ChangeEvent,
  type JSX,
  type KeyboardEvent,
  type MouseEvent,
  type SubmitEvent,
  startTransition,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useOptimistic,
  useRef,
  useState,
} from "react";
import { AllListsTable } from "@/components/all-lists-table.tsx";
import { CadenceMenu } from "@/components/cadence-menu.tsx";
import { useDateDialogs } from "@/components/date-dialogs.tsx";
import type { DateDraft } from "@/components/dated.ts";
import { EssayListSection } from "@/components/essay/essay-list-section.tsx";
import {
  type FolioList,
  folioMatches,
  type PinChanger,
  withPinChange,
} from "@/components/folio-list.ts";
import { editorFor, useListChanges } from "@/components/list-changes.ts";
import { ListChangeNotices } from "@/components/list-items.tsx";
import { NewListDialog } from "@/components/new-list-dialog.tsx";
import type { NewListZotero } from "@/components/new-list-zotero.ts";
import { QuestListSection } from "@/components/quest-list-section.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Alert } from "@/components/ui/form-message.tsx";
import { Icon } from "@/components/ui/icon.tsx";
import {
  ReorderableItem,
  ReorderableList,
} from "@/components/ui/reorderable-list.tsx";
import { useEntry } from "@/components/use-entry.ts";
import { ZoteroListSection } from "@/components/zotero/zotero-list-section.tsx";
import { withUpdateFeedback } from "@/errors/action-error.ts";
import type { QuestId } from "@/ids.ts";
import {
  ITEM_LIST_TYPE,
  LIST_ID,
  type ListId,
  sameText,
} from "@/lists/list.ts";
import type { ListItemId } from "@/lists/list-item.ts";
import type { ListItem } from "@/lists/list-item-store.ts";
import type { MoveQuest } from "@/lists/list-move-choices.ts";
import {
  pinListAction,
  placePinnedListAction,
} from "@/lists/list-pin-actions.ts";
import type { List } from "@/lists/list-store.ts";
import type { Rite } from "@/rites/rite.ts";
import type { Cadence, LocalDate, TaskHistory } from "@/streaks/streaks.ts";
import type { TallyQuest } from "@/tallies/tally.ts";
import { DATES_COPY } from "@/ui/copy/dates.ts";
import { LIST_PAGE_COPY } from "@/ui/copy/list-page.ts";
import { QUEST_OVERVIEW_COPY } from "@/ui/copy/quest-overview.ts";

const NO_MOVE_QUESTS: readonly MoveQuest[] = [];

const COPY: typeof QUEST_OVERVIEW_COPY.addBox = QUEST_OVERVIEW_COPY.addBox;

const PINNED_COPY: typeof QUEST_OVERVIEW_COPY.pinned =
  QUEST_OVERVIEW_COPY.pinned;

// The list the add box starts on: the first task list, else the first.
function startingTarget(lists: readonly List[]): List | undefined {
  return lists.find(({ type }) => type === "task") ?? lists[0];
}

// Nothing to add to: a quest with no list of list items only searches.
function addNothing(): Promise<boolean> {
  return Promise.resolve(false);
}

type IconName = Parameters<typeof Icon>[0]["name"];

// The add box under the quest's name, as on a list's page: a field that
// searches the quest's lists as it is typed in and adds its text to the
// list marked in gold, unless that list has the text already. The lists
// to add to are chips below it, with New list, which opens a dialog that
// makes a list of any type. Each add empties the field and keeps focus in
// it. Into a Dates list, Add opens the Add a date dialog on the field's
// text, and the field empties once the date is saved.
function AddBox({
  questId,
  lists,
  known,
  target,
  taken,
  matches,
  today,
  onTarget,
  onMade,
  onSearch,
  zotero,
}: {
  readonly questId: QuestId;
  readonly lists: readonly List[];
  // Every list of the quest, Zotero Collection lists too.
  readonly known: readonly ListId[];
  readonly target: List | undefined;
  // The items of the list the box adds to.
  readonly taken: readonly ListItem[];
  // How many of the lists' list items and references hold the search.
  readonly matches: number;
  // The quest's today, which a new date starts on.
  readonly today: LocalDate | undefined;
  readonly onTarget: (list: ListId) => void;
  // Called when a new list is made, with the lists there were before it.
  readonly onMade: (known: readonly ListId[]) => void;
  // Called with the field's search.
  readonly onSearch: (search: string) => void;
  // Zotero setup in New list, for the quest's owner; undefined for its
  // members.
  readonly zotero: NewListZotero | undefined;
}): JSX.Element {
  const groupLabelId = useId();
  const hintId = useId();
  const changes = useListChanges(questId);
  const { addTo } = changes;
  const [said, setSaid] = useState<string | undefined>();
  const [chosenCadence, setChosenCadence] = useState<Cadence>();
  let cadence: Cadence | undefined;
  if (target?.type === "task") {
    cadence = chosenCadence;
  }
  const addItem = useCallback(
    async (entry: string): Promise<boolean> => {
      setSaid(undefined);
      if (target === undefined) {
        return false;
      }
      const saved = await addTo(target, taken, entry, { cadence });
      if (saved) {
        setSaid(COPY.added(entry, target.name));
      }
      return saved;
    },
    [addTo, cadence, target, taken],
  );
  const { validate } = editorFor(target?.type ?? "task");
  let add = addItem;
  if (target === undefined) {
    add = addNothing;
  }
  const { text, problem, inputRef, change, submit, clear } = useEntry(
    validate,
    add,
  );
  const savedDate = useCallback(
    (_draft: DateDraft, status: string): void => {
      clear();
      setSaid(status);
    },
    [clear],
  );
  const dates = useDateDialogs({
    list: target,
    contents: taken,
    today,
    changes,
    onSaved: savedDate,
  });
  const { add: addDate } = dates;
  const dated = target?.type === "date";
  const submitDate = useCallback(
    (event: SubmitEvent<HTMLFormElement>): void => {
      event.preventDefault();
      setSaid(undefined);
      addDate(text.trim(), inputRef.current);
    },
    [addDate, inputRef, text],
  );
  let submitted: (event: SubmitEvent<HTMLFormElement>) => unknown = submit;
  if (dated) {
    submitted = submitDate;
  }
  const search = text.trim();
  let label = COPY.searchOnly;
  let placeholder = COPY.searchOnly;
  let hint = COPY.noList;
  if (target !== undefined) {
    label = LIST_PAGE_COPY.searchIn(target.type, target.name);
    placeholder = LIST_PAGE_COPY.search(target.type);
    const same = taken.find((item) => sameText(item, search));
    hint = LIST_PAGE_COPY.hint(target.type, cadence);
    if (dated) {
      ({ hint } = DATES_COPY);
      if (search !== "") {
        hint = DATES_COPY.matches(matches, search);
      }
    } else if (same !== undefined) {
      hint = LIST_PAGE_COPY.already(same.text, same.checkedOff);
    } else if (search !== "") {
      hint = LIST_PAGE_COPY.matches(target.type, matches, search, cadence);
    }
  } else if (search !== "") {
    hint = LIST_PAGE_COPY.matches("plain", matches, search);
  }
  const icon: IconName = "search";
  let hintClass = "add-box-hint";
  if (problem !== undefined) {
    hint = problem;
    hintClass = "add-box-hint error-text";
  }
  useEffect(() => {
    onSearch(search);
  }, [onSearch, search]);
  const choose = useCallback(
    (event: ChangeEvent<HTMLInputElement>): void => {
      const id = LIST_ID.safeParse(event.currentTarget.value).data;
      if (id !== undefined) {
        onTarget(id);
      }
    },
    [onTarget],
  );
  // A pointer's choice moves on to the field; the arrow keys stay in the
  // choices.
  const focusField = useCallback(
    (event: MouseEvent<HTMLInputElement>): void => {
      if (event.detail > 0) {
        inputRef.current?.focus();
      }
    },
    [inputRef],
  );
  // A new list becomes the add box's list, and the field takes focus.
  const made = useCallback(
    (before: readonly ListId[], name: string): void => {
      onMade(before);
      setSaid(COPY.made(name));
      inputRef.current?.focus();
    },
    [inputRef, onMade],
  );
  // Escape clears the search.
  const clearOnEscape = useCallback(
    (event: KeyboardEvent<HTMLInputElement>): void => {
      if (event.key === "Escape" && text !== "") {
        event.preventDefault();
        clear();
      }
    },
    [clear, text],
  );
  return (
    <form className="add-box" aria-label={COPY.label} onSubmit={submitted}>
      <div className="add-box-row">
        <Icon name={icon} />
        <input
          ref={inputRef}
          type="search"
          className="add-box-field"
          aria-label={label}
          aria-describedby={hintId}
          aria-invalid={problem !== undefined}
          placeholder={placeholder}
          value={text}
          onChange={change}
          onKeyDown={clearOnEscape}
        />
        {target?.type === "task" && (
          <CadenceMenu
            cadence={cadence}
            onChange={setChosenCadence}
            inputRef={inputRef}
            disabled={changes.busy}
          />
        )}
        <Button type="submit" disabled={changes.busy || target === undefined}>
          {COPY.add}
        </Button>
      </div>
      <p id={hintId} className={hintClass} aria-live="polite">
        {hint}
      </p>
      <div className="add-box-targets">
        <div
          role="radiogroup"
          aria-labelledby={groupLabelId}
          className="add-box-choices"
        >
          <span id={groupLabelId} className="add-box-choices-label">
            {COPY.target}
          </span>
          {lists.map((list) => (
            <label key={list.id} className="add-box-choice">
              <input
                type="radio"
                name={groupLabelId}
                value={list.id}
                checked={list.id === target?.id}
                onChange={choose}
                onClick={focusField}
              />
              <span className="wrap-anywhere">{list.name}</span>
            </label>
          ))}
        </div>
        <NewListDialog
          questId={questId}
          known={known}
          zotero={zotero}
          onMade={made}
        />
      </div>
      <ListChangeNotices
        changes={{
          ...changes,
          status: said,
        }}
      />
      {dates.dialog}
    </form>
  );
}

// The quest's pinned lists, in full, in their pinned order, in one
// column, or two on a wide enough page. Their handles reorder them for
// everyone in the quest.
function PinnedLists({
  questId,
  pinned,
  moveQuests,
  history,
  tallies,
  next,
  rites,
  target,
  search,
  today,
  onPin,
  onMove,
}: {
  readonly questId: QuestId;
  readonly pinned: readonly FolioList[];
  readonly moveQuests: readonly MoveQuest[];
  readonly history: TaskHistory | undefined;
  readonly tallies: TallyQuest | undefined;
  readonly next: ListItemId | undefined;
  readonly rites: readonly Rite[] | undefined;
  readonly target: ListId | undefined;
  readonly search: string;
  readonly today: LocalDate | undefined;
  readonly onPin: PinChanger;
  readonly onMove: (id: string, before: string | undefined) => Promise<boolean>;
}): JSX.Element {
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} className="pinned">
      <div className="folio-head">
        <h3 className="folio-heading" id={headingId}>
          {PINNED_COPY.title}
          <span className="folio-heading-count">
            {" "}
            <span aria-hidden={true} className="list-section-dot" />{" "}
            {PINNED_COPY.count(pinned.length)}
          </span>
        </h3>
        {pinned.length > 1 && (
          <p className="folio-hint">
            <span aria-hidden={true} className="list-section-dot" />{" "}
            {PINNED_COPY.dragHint.before} <Icon name="grip" />{" "}
            {PINNED_COPY.dragHint.after}
          </p>
        )}
      </div>
      {pinned.length === 0 && <p className="folio-empty">{PINNED_COPY.none}</p>}
      <div className="pinned-columns">
        <ReorderableList
          label={PINNED_COPY.title}
          className="pinned-lists"
          layout="columns"
          onMove={onMove}
        >
          {pinned.map(({ list, contents, href, zotero, essay }) => {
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
                  next={next}
                  rites={rites}
                  target={list.id === target}
                  search={search}
                  today={today}
                  onPin={onPin}
                />
              );
            } else {
              card = (
                <ZoteroListSection
                  zotero={zotero}
                  href={href}
                  search={search}
                  onPin={onPin}
                />
              );
            }
            return (
              <ReorderableItem
                key={list.id}
                id={list.id}
                className="pinned-item"
              >
                {card}
              </ReorderableItem>
            );
          })}
        </ReorderableList>
      </div>
    </section>
  );
}

// The quest's lists on its Overview, under its name: the add box, then
// the pinned lists in full, then a table of all the lists. The add box's
// list is marked in gold in its pinned list too, and its search filters
// the pinned lists and narrows the table to the lists that hold it. pins
// are the pinned lists' ids, in their pinned order.
function QuestFolio({
  questId,
  lists,
  pins: savedPins,
  history,
  moveQuests = NO_MOVE_QUESTS,
  tallies,
  next,
  rites,
  newListZotero,
  today,
}: {
  readonly questId: QuestId;
  readonly lists: readonly FolioList[];
  readonly pins: readonly ListId[];
  readonly history: TaskHistory | undefined;
  readonly moveQuests?: readonly MoveQuest[];
  readonly tallies: TallyQuest | undefined;
  readonly next: ListItemId | undefined;
  readonly rites: readonly Rite[] | undefined;
  // Zotero setup in New list, for the quest's owner alone.
  readonly newListZotero: NewListZotero | undefined;
  // The quest's today, which its dates are shown against.
  readonly today: LocalDate | undefined;
}): JSX.Element {
  const [chosen, setChosen] = useState<ListId | undefined>();
  const [search, setSearch] = useState("");
  // The quest's lists when a new list was asked for; the first list not
  // among them is the new one, which the add box moves to.
  const [awaited, setAwaited] = useState<readonly ListId[] | undefined>();
  const [pins, showPinChange] = useOptimistic(savedPins, withPinChange);
  const [problem, setProblem] = useState<string | undefined>();
  // A list unpinned from its own pin, whose row's pin takes focus once its
  // pinned list is gone.
  const unpinnedRef = useRef<ListId | undefined>(undefined);
  useLayoutEffect(() => {
    const id = unpinnedRef.current;
    if (id === undefined || pins.includes(id)) {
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
    (id: string, before: string | undefined): Promise<boolean> => {
      const moved = LIST_ID.safeParse(id).data;
      const ahead = LIST_ID.optional().safeParse(before);
      if (moved === undefined || !ahead.success) {
        return Promise.resolve(false);
      }
      setProblem(undefined);
      return new Promise<boolean>((saved) => {
        startTransition(async () => {
          showPinChange({ kind: "move", id: moved, before: ahead.data });
          const result = await withUpdateFeedback(
            () => placePinnedListAction(questId, moved, ahead.data),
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
  // Only item lists can take add box entries.
  const plain = lists.flatMap(({ list }) => {
    if (!ITEM_LIST_TYPE.safeParse(list.type).success) {
      return [];
    }
    return [list];
  });
  if (awaited !== undefined) {
    const made = plain.find(({ id }) => !awaited.includes(id));
    if (made !== undefined) {
      setAwaited(undefined);
      setChosen(made.id);
    }
  }
  const target = plain.find(({ id }) => id === chosen) ?? startingTarget(plain);
  const taken = lists.find(({ list }) => list.id === target?.id)?.contents;
  const matches = lists
    .map((folio) => folioMatches(questId, folio, search).length)
    .reduce((total, count) => total + count, 0);
  const known = lists.map(({ list }) => list.id);
  const pinnedLists = pins.flatMap((id) => {
    const folio = lists.find(({ list }) => list.id === id);
    if (folio === undefined) {
      return [];
    }
    return [folio];
  });
  return (
    <>
      <AddBox
        questId={questId}
        lists={plain}
        known={known}
        target={target}
        taken={taken ?? []}
        matches={matches}
        today={today}
        onTarget={setChosen}
        onMade={setAwaited}
        onSearch={setSearch}
        zotero={newListZotero}
      />
      {problem !== undefined && <Alert>{problem}</Alert>}
      <PinnedLists
        questId={questId}
        pinned={pinnedLists}
        moveQuests={moveQuests}
        history={history}
        tallies={tallies}
        next={next}
        rites={rites}
        target={target?.id}
        search={search}
        today={today}
        onPin={pin}
        onMove={move}
      />
      <AllListsTable
        questId={questId}
        lists={lists}
        pins={pins}
        search={search}
        today={today}
        onPin={pin}
        newList={
          <NewListDialog
            questId={questId}
            known={known}
            zotero={newListZotero}
            onMade={setAwaited}
            place="all-lists"
          />
        }
      />
    </>
  );
}

export { QuestFolio };
