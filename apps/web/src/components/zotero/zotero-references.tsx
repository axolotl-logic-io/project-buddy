"use client";

import {
  type JSX,
  type ReactNode,
  startTransition,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { ScrollEmpty, ScrollSection } from "@/components/scroll-heading.tsx";
import { ActionsMenu, MenuAction } from "@/components/ui/actions-menu.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Alert, FormStatus } from "@/components/ui/form-message.tsx";
import {
  ReorderableItem,
  ReorderableList,
  ReorderHandle,
} from "@/components/ui/reorderable-list.tsx";
import { TaskCheck } from "@/components/ui/task-check.tsx";
import { withUpdateFeedback } from "@/errors/action-error.ts";
import type { QuestId } from "@/ids.ts";
import type { ListId } from "@/lists/list.ts";
import { ZOTERO_COPY } from "@/ui/copy/zotero.ts";
import { romanNumeral } from "@/ui/roman-numeral.ts";
import {
  type Burial,
  filtersOn,
  type Mark,
  type ReferenceChange,
  type ReferenceFilters,
  referencesInView,
  shownCheck,
  splitReferences,
} from "@/zotero/reference-view.ts";
import { plainText } from "@/zotero/works-cited.ts";
import type { WorksCitedEntry, ZoteroReferenceId } from "@/zotero/zotero.ts";
import {
  buryZoteroReferenceAction,
  markZoteroReferenceAction,
  moveZoteroReferenceAction,
} from "@/zotero/zotero-actions.ts";
import type { ZoteroReference } from "@/zotero/zotero-list-store.ts";
import {
  REFERENCE_BODY,
  REFERENCE_LIST,
  REFERENCE_ROW,
} from "./reference-classes.ts";
import { ReferenceNotes } from "./zotero-notes.tsx";

const COPY: typeof ZOTERO_COPY.list = ZOTERO_COPY.list;
const FILTERS_COPY: typeof ZOTERO_COPY.filters = ZOTERO_COPY.filters;
const WORKS_COLUMNS = "@container/works flex flex-col";
const WORKS_LABEL =
  "flex items-center gap-2 after:h-px after:flex-1 after:bg-line/40";
const WORKS_ROW = `${REFERENCE_ROW} flex-wrap @works/works:flex-nowrap @works/works:gap-4`;

// A Works Cited entry as MLA sets it: its titles in italics, wrapping
// anywhere a long address needs to, and anything that follows its last
// word, such as the numerals of its notes.
function WorksCitedText({
  entry,
  hanging = true,
  children,
}: {
  readonly entry: WorksCitedEntry;
  readonly hanging?: boolean;
  readonly children?: ReactNode;
}): JSX.Element {
  let layout = "block wrap-anywhere";
  if (hanging === true) {
    layout += " ps-bibliography indent-bibliography";
  }
  return (
    <span className={layout}>
      {entry.map((run, index) => {
        const key = `${index}-${run.text}`;
        if (run.italic) {
          return <i key={key}>{run.text}</i>;
        }
        return <span key={key}>{run.text}</span>;
      })}
      {children}
    </span>
  );
}

// How many references the filters hide from the search's, with a way to
// clear them. Its status region stays mounted while nothing is hidden.
function FilterStatus({
  hidden,
  of,
  onClear,
}: {
  readonly hidden: number;
  readonly of: number;
  readonly onClear: () => void;
}): JSX.Element {
  let text: string | undefined;
  if (hidden > 0) {
    text = FILTERS_COPY.hidden(hidden, of);
  }
  return (
    <FormStatus
      icon="search"
      actions={
        hidden > 0 && (
          <Button variant="secondary" onClick={onClear}>
            {FILTERS_COPY.clear}
          </Button>
        )
      }
    >
      {text}
    </FormStatus>
  );
}

// The rubric numeral of each reference's notes, counted down the list in
// view: the first reference's notes are i and ii, the next one's iii.
function noteNumerals(
  references: readonly ZoteroReference[],
): ReadonlyMap<ZoteroReferenceId, readonly string[]> {
  const numerals = new Map<ZoteroReferenceId, readonly string[]>();
  let count = 0;
  for (const reference of references) {
    const first = count + 1;
    numerals.set(
      reference.id,
      reference.notes.map((_note, index) => romanNumeral(first + index)),
    );
    count += reference.notes.length;
  }
  return numerals;
}

// One reference: its checkmark, when the list shows them, its entry keyed
// to its notes, a link to the item in Zotero, its actions, and its notes
// beside it. A reference that has just been buried or unburied takes
// focus on its actions button as it arrives in its new section.
function ReferenceRow({
  questId,
  listId,
  reference,
  checkmarks,
  numerals,
  notesOpen,
  arrived,
  onMark,
  onBury,
}: {
  readonly questId: QuestId;
  readonly listId: ListId;
  readonly reference: ZoteroReference;
  readonly checkmarks: "markable" | "shown" | "hidden";
  readonly numerals: readonly string[];
  readonly notesOpen: boolean;
  readonly arrived: boolean;
  readonly onMark: (mark: Mark) => void;
  readonly onBury: (burial: Burial) => void;
}): JSX.Element {
  const text = plainText(reference.entry);
  const checked = shownCheck(reference);
  const moreRef = useRef<HTMLButtonElement>(null);
  const toggle = useCallback((): void => {
    onMark({ id: reference.id, checked: !checked });
  }, [checked, onMark, reference.id]);
  const bury = useCallback((): void => {
    onBury({ id: reference.id, buried: !reference.buried });
  }, [onBury, reference.buried, reference.id]);
  useEffect(() => {
    if (arrived) {
      moreRef.current?.focus();
    }
  }, [arrived]);
  let burialIcon: "bury" | "unbury" = "bury";
  let burialLabel = COPY.bury;
  if (reference.buried) {
    burialIcon = "unbury";
    burialLabel = COPY.unbury;
  }
  let onChange: (() => void) | undefined;
  if (checkmarks === "markable") {
    onChange = toggle;
  }
  return (
    <ReorderableItem
      id={reference.id}
      className={WORKS_ROW}
      data-pending={reference.pending !== undefined}
    >
      {checkmarks !== "hidden" && (
        <TaskCheck
          checked={checked}
          onChange={onChange}
          disabled={checkmarks !== "markable"}
          label={COPY.check(text)}
        />
      )}
      <div className={REFERENCE_BODY}>
        <WorksCitedText entry={reference.entry}>
          {numerals.length > 0 && (
            <sup
              className="font-(family-name:--initial-font) text-(color:--rubric) ms-0.5 font-semibold text-xs"
              aria-hidden="true"
            >
              {numerals.join(" ")}
            </sup>
          )}
        </WorksCitedText>
        <span className="flex flex-wrap gap-3 text-sm">
          {reference.pending !== undefined && (
            <span className="text-muted text-sm italic">{COPY.waiting}</span>
          )}
          {reference.href !== undefined && (
            <a
              className="text-muted underline underline-offset-2 hover:text-foreground"
              href={reference.href}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={COPY.openInZoteroFor(text)}
            >
              {COPY.openInZotero}
            </a>
          )}
        </span>
      </div>
      <span className="editable-actions">
        <ReorderHandle id={reference.id} text={text} />
        <ActionsMenu label={COPY.actions(text)} triggerRef={moreRef}>
          <MenuAction icon={burialIcon} onSelect={bury}>
            {burialLabel}
          </MenuAction>
        </ActionsMenu>
      </span>
      <ReferenceNotes
        place={{ questId, listId, referenceId: reference.id }}
        entry={text}
        notes={reference.notes}
        numerals={numerals}
        open={notesOpen}
      />
    </ReorderableItem>
  );
}

// A Zotero Collection list's references in the list's order, narrowed by
// the search and the filters, with the buried ones under Buried. Everyone
// in the quest may reorder the others while nothing narrows them, bury and
// unbury them, and mark them when markable; each mark waits for the
// owner's next sync, while the order and burials stay in Project Buddy.
function ZoteroReferences({
  questId,
  listId,
  label,
  references,
  showChange,
  checkmarks,
  notesOpen,
  search,
  filters,
  onClearFilters,
}: {
  readonly questId: QuestId;
  readonly listId: ListId;
  readonly label: string;
  readonly references: readonly ZoteroReference[];
  readonly showChange: (change: ReferenceChange) => void;
  readonly checkmarks: "markable" | "shown" | "hidden";
  // Whether people may add and edit notes: while the list's collection is
  // available.
  readonly notesOpen: boolean;
  readonly search: string;
  readonly filters: ReferenceFilters;
  readonly onClearFilters: () => void;
}): JSX.Element {
  const [problem, setProblem] = useState<string | undefined>();
  const [arrived, setArrived] = useState<ZoteroReferenceId | undefined>();
  const mark = useCallback(
    (change: Mark): void => {
      setProblem(undefined);
      startTransition(async () => {
        showChange({ kind: "mark", ...change });
        const result = await withUpdateFeedback(
          () =>
            markZoteroReferenceAction(
              questId,
              listId,
              change.id,
              change.checked,
            ),
          (message) => ({ ok: false, message }),
        );
        if (!result.ok) {
          setProblem(result.message);
        }
      });
    },
    [listId, questId, showChange],
  );
  const bury = useCallback(
    (burial: Burial): void => {
      setProblem(undefined);
      setArrived(burial.id);
      startTransition(async () => {
        showChange({ kind: "bury", ...burial });
        const result = await withUpdateFeedback(
          () =>
            buryZoteroReferenceAction(
              questId,
              listId,
              burial.id,
              burial.buried,
            ),
          (message) => ({ ok: false, message }),
        );
        if (!result.ok) {
          setProblem(result.message);
        }
      });
    },
    [listId, questId, showChange],
  );
  const move = useCallback(
    (id: string, before: string | undefined): Promise<boolean> => {
      setProblem(undefined);
      return new Promise<boolean>((saved) => {
        startTransition(async () => {
          showChange({ kind: "move", id, before });
          const result = await withUpdateFeedback(
            () => moveZoteroReferenceAction(questId, listId, id, before),
            (message) => ({ ok: false, message }),
          );
          if (!result.ok) {
            setProblem(result.message);
          }
          saved(result.ok);
        });
      });
    },
    [listId, questId, showChange],
  );
  const { searched, inView } = referencesInView(references, search, filters);
  // Moving a reference among some of them would leave the hidden ones out
  // of place, so the references reorder only while nothing narrows them.
  let onMove: typeof move | undefined = move;
  if (search.trim() !== "" || filtersOn(filters) > 0) {
    onMove = undefined;
  }
  const { open, buried } = splitReferences(inView);
  // The notes are numbered down the page: the list, then Buried.
  const numerals = noteNumerals([...open, ...buried]);
  function row(reference: ZoteroReference): JSX.Element {
    return (
      <ReferenceRow
        key={reference.id}
        questId={questId}
        listId={listId}
        reference={reference}
        checkmarks={checkmarks}
        numerals={numerals.get(reference.id) ?? []}
        notesOpen={notesOpen}
        arrived={reference.id === arrived}
        onMark={mark}
        onBury={bury}
      />
    );
  }
  return (
    <>
      <FilterStatus
        hidden={searched.length - inView.length}
        of={searched.length}
        onClear={onClearFilters}
      />
      {open.length > 0 && (
        <div className={WORKS_COLUMNS}>
          <div
            className="label-caps label-case font-(family-name:--label-font) text-(color:--label-ink) @max-works/works:sr-only grid grid-cols-works gap-4 px-2.5 pb-1 font-semibold text-sm tracking-(--label-tracking)"
            aria-hidden="true"
          >
            <span className={WORKS_LABEL}>{ZOTERO_COPY.notes.works}</span>
            <span className={WORKS_LABEL}>{ZOTERO_COPY.notes.heading}</span>
          </div>
          <ReorderableList
            label={label}
            className={REFERENCE_LIST}
            onMove={onMove}
          >
            {open.map(row)}
          </ReorderableList>
        </div>
      )}
      {searched.length === 0 && search.trim() !== "" && (
        <ScrollEmpty>{COPY.noMatch(search.trim())}</ScrollEmpty>
      )}
      {inView.length === 0 && searched.length > 0 && (
        <ScrollEmpty>{FILTERS_COPY.noMatch}</ScrollEmpty>
      )}
      {buried.length > 0 && (
        <ScrollSection title={COPY.buried} count={buried.length}>
          <div className={WORKS_COLUMNS}>
            <ReorderableList label={COPY.buried} className={REFERENCE_LIST}>
              {buried.map(row)}
            </ReorderableList>
          </div>
        </ScrollSection>
      )}
      {problem !== undefined && <Alert>{problem}</Alert>}
    </>
  );
}

export { WorksCitedText, ZoteroReferences };
