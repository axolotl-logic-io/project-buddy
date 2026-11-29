"use client";

import {
  type JSX,
  type ReactNode,
  startTransition,
  useCallback,
  useOptimistic,
  useState,
} from "react";
import { Alert } from "@/components/ui/form-message.tsx";
import {
  ReorderableItem,
  ReorderableList,
  ReorderHandle,
} from "@/components/ui/reorderable-list.tsx";
import { TaskCheck } from "@/components/ui/task-check.tsx";
import type { QuestId } from "@/ids.ts";
import type { ListId } from "@/lists/list.ts";
import { ZOTERO_COPY } from "@/ui/copy/zotero.ts";
import { romanNumeral } from "@/ui/roman-numeral.ts";
import { entryHolds, plainText } from "@/zotero/works-cited.ts";
import type { WorksCitedEntry, ZoteroReferenceId } from "@/zotero/zotero.ts";
import {
  markZoteroReferenceAction,
  moveZoteroReferenceAction,
} from "@/zotero/zotero-actions.ts";
import type { ZoteroReference } from "@/zotero/zotero-list-store.ts";
import { ReferenceNotes } from "./zotero-notes.tsx";

const COPY: typeof ZOTERO_COPY.list = ZOTERO_COPY.list;

// A Works Cited entry as MLA sets it: its titles in italics, wrapping
// anywhere a long address needs to, and anything that follows its last
// word, such as the numerals of its notes.
function WorksCitedText({
  entry,
  children,
}: {
  readonly entry: WorksCitedEntry;
  readonly children?: ReactNode;
}): JSX.Element {
  return (
    <span className="zotero-entry">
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

interface Mark {
  readonly id: ZoteroReferenceId;
  readonly checked: boolean;
}

// A reference moved to just before another, or to the end, by their ids.
interface Move {
  readonly id: string;
  readonly before: string | undefined;
}

type Change =
  | ({ readonly kind: "mark" } & Mark)
  | ({ readonly kind: "move" } & Move);

// The reference's checkmark as the page shows it: a change waiting for the
// next sync, else the checkmark Zotero had at the last sync.
function shownCheck(reference: ZoteroReference): boolean {
  return reference.pending ?? reference.checked ?? false;
}

function withMove(
  references: readonly ZoteroReference[],
  { id, before }: Move,
): readonly ZoteroReference[] {
  const moved = references.find((reference) => reference.id === id);
  if (moved === undefined) {
    return references;
  }
  const rest = references.filter((reference) => reference.id !== id);
  let at = rest.findIndex((reference) => reference.id === before);
  if (at < 0) {
    at = rest.length;
  }
  return [...rest.slice(0, at), moved, ...rest.slice(at)];
}

// The references as the page shows them while a change saves.
function withChange(
  references: readonly ZoteroReference[],
  change: Change,
): readonly ZoteroReference[] {
  if (change.kind === "move") {
    return withMove(references, change);
  }
  return withMark(references, change);
}

function withMark(
  references: readonly ZoteroReference[],
  mark: Mark,
): readonly ZoteroReference[] {
  return references.map((reference) => {
    if (reference.id !== mark.id) {
      return reference;
    }
    let pending: boolean | undefined = mark.checked;
    if (mark.checked === reference.checked) {
      pending = undefined;
    }
    return { ...reference, pending };
  });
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
// to its notes, a link to the item in Zotero, and its notes beside it.
function ReferenceRow({
  questId,
  listId,
  reference,
  checkmarks,
  numerals,
  notesOpen,
  onMark,
}: {
  readonly questId: QuestId;
  readonly listId: ListId;
  readonly reference: ZoteroReference;
  readonly checkmarks: "markable" | "shown" | "hidden";
  readonly numerals: readonly string[];
  readonly notesOpen: boolean;
  readonly onMark: (mark: Mark) => void;
}): JSX.Element {
  const text = plainText(reference.entry);
  const checked = shownCheck(reference);
  const toggle = useCallback(
    (): void => onMark({ id: reference.id, checked: !checked }),
    [checked, onMark, reference.id],
  );
  let onChange: (() => void) | undefined;
  if (checkmarks === "markable") {
    onChange = toggle;
  }
  return (
    <ReorderableItem
      id={reference.id}
      className="zotero-reference"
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
      <div className="zotero-reference-body">
        <WorksCitedText entry={reference.entry}>
          {numerals.length > 0 && (
            <sup className="zotero-note-ref" aria-hidden="true">
              {numerals.join(" ")}
            </sup>
          )}
        </WorksCitedText>
        <span className="zotero-reference-meta">
          {reference.pending !== undefined && (
            <span className="zotero-reference-waiting">{COPY.waiting}</span>
          )}
          {reference.href !== undefined && (
            <a
              className="zotero-reference-open"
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
      <ReorderHandle id={reference.id} text={text} />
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

// A Zotero Collection list's references in the list's order, filtered by
// the search. Everyone in the quest may reorder them while nothing is
// searched for, and mark them when markable; each mark waits for the
// owner's next sync, while the order stays in Project Buddy.
function ZoteroReferences({
  questId,
  listId,
  label,
  references,
  checkmarks,
  notesOpen,
  search,
}: {
  readonly questId: QuestId;
  readonly listId: ListId;
  readonly label: string;
  readonly references: readonly ZoteroReference[];
  readonly checkmarks: "markable" | "shown" | "hidden";
  // Whether people may add and edit notes: while the list's collection is
  // available.
  readonly notesOpen: boolean;
  readonly search: string;
}): JSX.Element {
  const [shown, showChange] = useOptimistic(references, withChange);
  const [problem, setProblem] = useState<string | undefined>();
  const mark = useCallback(
    (change: Mark): void => {
      setProblem(undefined);
      startTransition(async () => {
        showChange({ kind: "mark", ...change });
        const result = await markZoteroReferenceAction(
          questId,
          listId,
          change.id,
          change.checked,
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
          const result = await moveZoteroReferenceAction(
            questId,
            listId,
            id,
            before,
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
  let inView = shown;
  // Moving a reference among some of them would leave the hidden ones out
  // of place, so the references reorder only while nothing is searched for.
  let onMove: typeof move | undefined = move;
  if (search.trim() !== "") {
    inView = shown.filter((reference) => entryHolds(reference.entry, search));
    onMove = undefined;
  }
  const numerals = noteNumerals(inView);
  return (
    <>
      {inView.length > 0 && (
        <div className="zotero-works">
          <div className="zotero-works-heads" aria-hidden="true">
            <span className="zotero-works-head">{ZOTERO_COPY.notes.works}</span>
            <span className="zotero-works-head">
              {ZOTERO_COPY.notes.heading}
            </span>
          </div>
          <ReorderableList
            label={label}
            className="zotero-references"
            onMove={onMove}
          >
            {inView.map((reference) => (
              <ReferenceRow
                key={reference.id}
                questId={questId}
                listId={listId}
                reference={reference}
                checkmarks={checkmarks}
                numerals={numerals.get(reference.id) ?? []}
                notesOpen={notesOpen}
                onMark={mark}
              />
            ))}
          </ReorderableList>
        </div>
      )}
      {inView.length === 0 && search.trim() !== "" && (
        <p className="list-page-empty">{COPY.noMatch(search.trim())}</p>
      )}
      {problem !== undefined && <Alert>{problem}</Alert>}
    </>
  );
}

export { WorksCitedText, ZoteroReferences };
