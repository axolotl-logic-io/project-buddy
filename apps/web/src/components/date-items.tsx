"use client";

import {
  type ChangeEvent,
  type JSX,
  type KeyboardEvent,
  type SubmitEvent,
  type SyntheticEvent,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import { useDateDialogs } from "@/components/date-dialogs.tsx";
import { dayWords } from "@/components/date-words.ts";
import type { DateDraft, DatedRow } from "@/components/dated.ts";
import { useListChanges } from "@/components/list-changes.ts";
import { holds } from "@/components/list-filters.ts";
import { ListChangeNotices, ListItemRow } from "@/components/list-items.tsx";
import { useItemMove } from "@/components/move-item-dialog.tsx";
import { ScrollEmpty } from "@/components/scroll-heading.tsx";
import {
  AddBox,
  AddBoxField,
  AddBoxHint,
  AddBoxRow,
} from "@/components/ui/add-box.tsx";
import { Button } from "@/components/ui/button.tsx";
import {
  EditableList,
  EditableListScope,
} from "@/components/ui/editable-list.tsx";
import { FolioDivider } from "@/components/ui/folio-divider.tsx";
import { Icon } from "@/components/ui/icon.tsx";
import type { QuestId } from "@/ids.ts";
import { isPast, splitPast } from "@/lists/dates.ts";
import type { ListItemChange } from "@/lists/list-item.ts";
import type { ListItem } from "@/lists/list-item-store.ts";
import type { MoveQuest } from "@/lists/list-move-choices.ts";
import type { List } from "@/lists/list-store.ts";
import type { LocalDate } from "@/streaks/streaks.ts";
import { DATES_COPY } from "@/ui/copy/dates.ts";
import { LIST_PAGE_COPY } from "@/ui/copy/list-page.ts";

// Whether a list item is the draft just saved.
function isFresh(item: ListItem, fresh: DateDraft | undefined): boolean {
  return (
    fresh !== undefined && item.text === fresh.text && item.day === fresh.day
  );
}

// A Dates list's dates on its page (use-cases/lists.md,
// use_case_date_lists): the box that searches them, with Add, which opens
// the Add a date dialog on its text; then, under a closed Past fold, the
// dates before today, and after it the rest, all in day order, with no
// reordering. A date's leaf opens Change date. Saving a new date empties
// the box, gives it focus and marks the date where it lands, opening the
// fold when it is past; cancelling keeps the box's text.
function DateItems({
  questId,
  list,
  contents,
  quests,
  today,
}: {
  readonly questId: QuestId;
  readonly list: List;
  readonly contents: readonly ListItem[];
  readonly quests: readonly MoveQuest[];
  readonly today: LocalDate;
}): JSX.Element {
  const hintId = useId();
  const pastHeadingId = useId();
  const changes = useListChanges(questId, { listId: list.id });
  const { runOn, busy } = changes;
  const [text, setText] = useState<string>("");
  const [pastOpen, setPastOpen] = useState<boolean>(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const saved = useCallback(
    ({ day }: DateDraft): void => {
      setText("");
      if (isPast(day, today)) {
        setPastOpen(true);
      }
    },
    [today],
  );
  const dates = useDateDialogs({
    list,
    contents,
    today,
    changes,
    onSaved: saved,
  });
  const { fresh } = dates;
  // The date just saved comes into view where it lands.
  useEffect(() => {
    if (fresh !== undefined) {
      listRef.current
        ?.querySelector('.date-mark[data-fresh="true"]')
        ?.scrollIntoView({ block: "nearest" });
    }
  }, [fresh]);
  const run = useCallback(
    (listChange: ListItemChange): Promise<boolean> => runOn(list, listChange),
    [runOn, list],
  );
  const write = useCallback((event: ChangeEvent<HTMLInputElement>): void => {
    setText(event.currentTarget.value);
  }, []);
  const { add, change, move } = dates;
  const openAdd = useCallback(
    (event: SubmitEvent<HTMLFormElement>): void => {
      event.preventDefault();
      add(text.trim(), inputRef.current);
    },
    [add, text],
  );
  const itemMove = useItemMove({
    questId,
    list,
    quests,
    changes,
    toDate: move,
    fallback: inputRef,
  });
  const clearOnEscape = useCallback(
    (event: KeyboardEvent<HTMLInputElement>): void => {
      if (event.key === "Escape" && text !== "") {
        event.preventDefault();
        setText("");
      }
    },
    [text],
  );
  const toggle = useCallback(
    (event: SyntheticEvent<HTMLDetailsElement>): void => {
      setPastOpen(event.currentTarget.open);
    },
    [],
  );
  const search = text.trim();
  const found = contents.filter((item) => holds(item, search));
  const { past, coming } = splitPast(found, today);
  let hint: string = DATES_COPY.hint;
  if (search !== "") {
    hint = DATES_COPY.matches(found.length, search);
  }
  function row(item: ListItem): JSX.Element {
    let dated: DatedRow | undefined;
    if (item.day !== null) {
      dated = {
        words: dayWords(item.day, today),
        fresh: isFresh(item, fresh),
        change,
      };
    }
    return (
      <ListItemRow
        key={item.id}
        questId={questId}
        item={item}
        list={list}
        run={run}
        busy={busy}
        match={search}
        dated={dated}
        showMove={itemMove.show}
      />
    );
  }
  const field = LIST_PAGE_COPY.searchIn(list.type, list.name);
  return (
    <EditableListScope blocked={busy}>
      <AddBox aria-label={field} onSubmit={openAdd}>
        <AddBoxRow icon="search">
          <AddBoxField
            ref={inputRef}
            type="search"
            aria-label={field}
            aria-describedby={hintId}
            placeholder={LIST_PAGE_COPY.search(list.type)}
            value={text}
            onChange={write}
            onKeyDown={clearOnEscape}
          />
          <Button type="submit" disabled={busy}>
            {LIST_PAGE_COPY.add}
          </Button>
        </AddBoxRow>
        <AddBoxHint id={hintId} className="text-muted" aria-live="polite">
          {hint}
        </AddBoxHint>
        <ListChangeNotices changes={changes} />
      </AddBox>
      <FolioDivider />
      <div ref={listRef} className="date-list">
        {past.length > 0 && (
          <details
            aria-labelledby={pastHeadingId}
            className="date-past group/past mb-1 border-line/60 border-b border-dashed pb-1"
            open={pastOpen}
            onToggle={toggle}
          >
            <summary
              className="flex min-h-(--target-size) cursor-pointer list-none items-center gap-1.5 rounded-control px-2.5 font-semibold text-muted text-sm hover:text-foreground [&::-webkit-details-marker]:hidden"
              id={pastHeadingId}
            >
              <Icon
                className="group-open/past:rotate-90 motion-safe:transition-transform"
                name="chevron-right"
              />
              {DATES_COPY.pastCount(past.length)}
            </summary>
            <EditableList label={DATES_COPY.past}>{past.map(row)}</EditableList>
          </details>
        )}
        {coming.length > 0 && (
          <EditableList label={list.name}>{coming.map(row)}</EditableList>
        )}
      </div>
      {found.length === 0 && search !== "" && (
        <ScrollEmpty>{LIST_PAGE_COPY.noMatch(list.type, search)}</ScrollEmpty>
      )}
      {itemMove.dialog}
      {dates.dialog}
    </EditableListScope>
  );
}

export { DateItems };
