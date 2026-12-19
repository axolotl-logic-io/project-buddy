"use client";

import type { Route } from "next";
import {
  type JSX,
  type ReactNode,
  type Ref,
  startTransition,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import { changeZoteroReferenceAction } from "@/actions/zotero/zotero-actions.ts";
import { Notes } from "@/client/features/passages/notes.tsx";
import { ActionsMenu, MenuAction } from "@/client/shared/ui/actions-menu.tsx";
import { Button } from "@/client/shared/ui/button.tsx";
import { PinnedPassageCard } from "@/client/shared/ui/pinned-card.tsx";
import {
  ReorderableItem,
  ReorderableList,
  ReorderHandle,
} from "@/client/shared/ui/placement.tsx";
import { useNotification } from "@/client/shared/ui/use-notification.ts";
import type { Passage } from "@/shared/contracts/passages/passage.ts";
import type {
  ZoteroReference,
  ZoteroReferenceSummary,
} from "@/shared/contracts/zotero/zotero-passage.ts";
import type { GrimoireId } from "@/shared/domain/ids.ts";
import type { PassageId } from "@/shared/domain/passages/passage.ts";
import { plainText } from "@/shared/domain/zotero/works-cited.ts";
import type {
  ReferenceChange,
  WorksCitedEntry,
  ZoteroReferenceId,
} from "@/shared/domain/zotero/zotero.ts";
import { GRIMOIRE_OVERVIEW_COPY } from "@/shared/presentation/copy/grimoire-overview.ts";
import { ZOTERO_COPY } from "@/shared/presentation/copy/zotero.ts";
import {
  PassageEmpty,
  PassageSection,
} from "@/shared/presentation/passages/passage-heading.tsx";
import type { PinChanger } from "@/shared/presentation/passages/passage-summary.ts";
import { romanNumeral } from "@/shared/presentation/roman-numeral.ts";
import { FormStatus } from "@/shared/presentation/ui/form-message.tsx";
import { Icon } from "@/shared/presentation/ui/icon.tsx";
import { TaskCheck } from "@/shared/presentation/ui/task-check.tsx";
import {
  filtersOn,
  type ReferenceFilters,
  referencesInView,
  shownCheck,
  splitReferences,
} from "@/shared/presentation/zotero/reference-view.ts";
import { WorksCitedText } from "@/shared/presentation/zotero/works-cited-text.tsx";

const COPY: typeof ZOTERO_COPY.list = ZOTERO_COPY.list;
const FILTERS_COPY: typeof ZOTERO_COPY.filters = ZOTERO_COPY.filters;
const REFERENCE_LIST = "zotero-references flex flex-col";
const REFERENCE_ROW =
  "flex items-start gap-2 px-2.5 py-2 not-first:border-line/30 not-first:border-t";
const REFERENCE_BODY = "flex min-w-0 flex-1 flex-col gap-1";
const WORKS_COLUMNS = "@container/works flex flex-col";
const WORKS_LABEL =
  "flex items-center gap-2 after:h-px after:flex-1 after:bg-line/40";
const WORKS_ROW = `${REFERENCE_ROW} flex-wrap @works/works:flex-nowrap @works/works:gap-4`;

function ReferenceEntry({
  entry,
  numerals,
  children,
}: {
  readonly entry: WorksCitedEntry;
  readonly numerals?: readonly string[];
  readonly children?: ReactNode;
}): JSX.Element {
  return (
    <div className={REFERENCE_BODY}>
      <WorksCitedText entry={entry}>
        {numerals !== undefined && numerals.length > 0 && (
          <sup
            className="ms-0.5 font-initial font-semibold text-rubric text-xs"
            aria-hidden="true"
          >
            {numerals.join(" ")}
          </sup>
        )}
      </WorksCitedText>
      {children}
    </div>
  );
}

function PinnedZoteroReferences({
  list,
  references,
  href,
  onPin,
}: {
  readonly list: Passage;
  readonly references: readonly ZoteroReferenceSummary[];
  readonly href: Route;
  readonly onPin: PinChanger;
}): JSX.Element {
  const buriedId = useId();
  const [expanded, setExpanded] = useState(false);
  const toggle = useCallback((): void => {
    setExpanded((shown) => !shown);
  }, []);
  const { open, buried } = splitReferences(references);
  function rows(
    label: string,
    entries: readonly ZoteroReferenceSummary[],
  ): JSX.Element {
    return (
      <ul aria-label={label} className={REFERENCE_LIST}>
        {entries.map(({ id, entry }) => (
          <li key={id} className={REFERENCE_ROW}>
            <ReferenceEntry entry={entry} />
          </li>
        ))}
      </ul>
    );
  }
  return (
    <PinnedPassageCard
      list={list}
      href={href}
      size={COPY.count(open.length)}
      onPin={onPin}
    >
      {open.length > 0 && rows(list.name, open)}
      {buried.length > 0 && (
        <>
          <div className="-mx-1.5 flex flex-wrap items-center gap-x-1 border-line/50 border-t text-sm first:border-t-0">
            <Button
              variant="chip"
              size="sm"
              className="group ms-auto"
              aria-expanded={expanded}
              aria-controls={buriedId}
              onClick={toggle}
            >
              <Icon
                className="group-aria-expanded:rotate-90"
                name="chevron-right"
              />
              {GRIMOIRE_OVERVIEW_COPY.pinned.buried(buried.length)}
            </Button>
          </div>
          <div
            id={buriedId}
            className="border-line/30 border-t py-1"
            hidden={expanded === false}
          >
            {rows(COPY.buried, buried)}
          </div>
        </>
      )}
    </PinnedPassageCard>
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
// beside it.
function ReferenceRow({
  questId,
  listId,
  reference,
  checkmarks,
  numerals,
  notesOpen,
  actionsRef,
  onEdit,
}: {
  readonly questId: GrimoireId;
  readonly listId: PassageId;
  readonly reference: ZoteroReference;
  readonly checkmarks: "markable" | "shown" | "hidden";
  readonly numerals: readonly string[];
  readonly notesOpen: boolean;
  readonly actionsRef: Ref<HTMLButtonElement>;
  readonly onEdit: (change: ReferenceChange) => void;
}): JSX.Element {
  const text = plainText(reference.entry);
  const checked = shownCheck(reference);
  const toggle = useCallback((): void => {
    onEdit({ kind: "mark", id: reference.id, checked: !checked });
  }, [checked, onEdit, reference.id]);
  const bury = useCallback((): void => {
    onEdit({ kind: "bury", id: reference.id, buried: !reference.buried });
  }, [onEdit, reference.buried, reference.id]);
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
      <ReferenceEntry entry={reference.entry} numerals={numerals}>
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
      </ReferenceEntry>
      <span>
        <ReorderHandle id={reference.id} text={text} />
        <ActionsMenu label={COPY.actions(text)} triggerRef={actionsRef}>
          <MenuAction icon={burialIcon} onSelect={bury}>
            {burialLabel}
          </MenuAction>
        </ActionsMenu>
      </span>
      <Notes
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
// owner's next sync, while the order and burials stay in Drudgery's Downfall.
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
  readonly questId: GrimoireId;
  readonly listId: PassageId;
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
  const notify = useNotification();
  const [requestedFocus, setRequestedFocus] = useState<
    | {
        readonly change: Extract<ReferenceChange, { kind: "bury" }>;
        readonly targetId: string;
      }
    | undefined
  >(undefined);
  const targetRef = useRef<HTMLButtonElement>(null);
  const view = useMemo(() => {
    const { searched, inView } = referencesInView(references, search, filters);
    return { searched, inView, ...splitReferences(inView) };
  }, [filters, references, search]);
  const edit = useCallback(
    (change: ReferenceChange, done?: (ok: boolean) => void): void => {
      notify(undefined);
      if (change.kind === "bury") {
        let targetId = change.id;
        if (change.buried) {
          const { open } = view;
          const index = open.findIndex(({ id }) => id === change.id);
          targetId = (open[index + 1] ?? open[index - 1])?.id ?? change.id;
        }
        setRequestedFocus({ change, targetId });
      }
      startTransition(async () => {
        showChange(change);
        const result = await changeZoteroReferenceAction(
          questId,
          listId,
          change,
        );
        if (!result.ok) {
          notify(result.message, { error: true });
        }
        done?.(result.ok);
      });
    },
    [listId, notify, questId, showChange, view],
  );
  const move = useCallback(
    (id: string, before: string | undefined): Promise<boolean> =>
      new Promise<boolean>((saved) => {
        edit({ kind: "move", id, before }, saved);
      }),
    [edit],
  );
  const { searched, inView, open, buried } = view;
  // Moving a reference among some of them would leave the hidden ones out
  // of place, so the references reorder only while nothing narrows them.
  let onMove: typeof move | undefined = move;
  if (search.trim() !== "" || filtersOn(filters) > 0) {
    onMove = undefined;
  }
  // Wait for the reference's move to commit so the closing menu has released focus.
  let readyFocus: typeof requestedFocus;
  if (
    requestedFocus !== undefined &&
    references.some(
      (reference) =>
        reference.id === requestedFocus.change.id &&
        reference.buried === requestedFocus.change.buried,
    )
  ) {
    readyFocus = requestedFocus;
  }
  useEffect(() => {
    if (readyFocus !== undefined) {
      targetRef.current?.focus({ preventScroll: readyFocus.change.buried });
    }
  }, [readyFocus]);
  // The notes are numbered down the page: the list, then Buried.
  const numerals = noteNumerals([...open, ...buried]);
  function row(reference: ZoteroReference): JSX.Element {
    let actionsRef: Ref<HTMLButtonElement> = null;
    if (readyFocus?.targetId === reference.id) {
      actionsRef = targetRef;
    }
    return (
      <ReferenceRow
        key={reference.id}
        questId={questId}
        listId={listId}
        reference={reference}
        checkmarks={checkmarks}
        numerals={numerals.get(reference.id) ?? []}
        notesOpen={notesOpen}
        actionsRef={actionsRef}
        onEdit={edit}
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
            className="label-caps label-case @max-works/works:sr-only grid grid-cols-works gap-4 px-2.5 pb-1 font-label font-semibold text-label-ink text-sm tracking-(--label-tracking)"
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
        <PassageEmpty>{COPY.noMatch(search.trim())}</PassageEmpty>
      )}
      {inView.length === 0 && searched.length > 0 && (
        <PassageEmpty>{FILTERS_COPY.noMatch}</PassageEmpty>
      )}
      {buried.length > 0 && (
        <PassageSection title={COPY.buried} count={buried.length}>
          <div className={WORKS_COLUMNS}>
            <ReorderableList label={COPY.buried} className={REFERENCE_LIST}>
              {buried.map(row)}
            </ReorderableList>
          </div>
        </PassageSection>
      )}
    </>
  );
}

export { PinnedZoteroReferences, ZoteroReferences };
