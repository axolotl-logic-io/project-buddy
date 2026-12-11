"use client";

import { useCallback, useOptimistic, useRef } from "react";
import { useListHandoff } from "@/components/list-handoff.ts";
import type { EditorOptions } from "@/components/ui/editable-list-contract.ts";
import {
  type ActionLink,
  type Outcome,
  type SavedQuestAction,
  useQuestAction,
} from "@/components/use-quest-action.ts";
import type { QuestId } from "@/ids.ts";
import {
  type ListId,
  type ListType,
  listItemLimit,
  listItemText,
  sameText,
} from "@/lists/list.ts";
import type { ListItemChange, ListItemId } from "@/lists/list-item.ts";
import { changeListItemAction } from "@/lists/list-item-actions.ts";
import type { ListItem } from "@/lists/list-item-store.ts";
import type { ListAddress } from "@/lists/list-path.ts";
import type { List } from "@/lists/list-store.ts";
import type { Cadence } from "@/streaks/streaks.ts";
import {
  type Tally,
  type TallyChange,
  type TallyChanges,
  type TallyQuest,
  withTallyChange,
} from "@/tallies/tally.ts";
import {
  incrementTallyAction,
  setTallyDayAction,
} from "@/tallies/tally-actions.ts";
import { LISTS_COPY } from "@/ui/copy/lists.ts";
import { TALLIES_COPY } from "@/ui/copy/tallies.ts";

// The list a change is in.
type ListOf = Pick<List, "id" | "type">;

// What a change shows the moment it runs: its change to the page, and the
// status that says what it saved.
interface ChangeShown {
  readonly show?: () => void;
  readonly status?: string;
  // The submitting form shows its own pending status and refusal.
  readonly formProblem?: (problem: string) => void;
}

interface ListHistoryAction {
  readonly kind: "undo" | "redo";
  readonly run: () => Promise<void>;
}

// Changes to the quest's list items, with feedback and the available Undo
// or Redo action.
interface ListChanges {
  // Adds to the chosen list unless it already has the text. A cadence
  // applies only to a task list.
  readonly addTo: (
    list: ListOf,
    contents: readonly ListItem[],
    text: string,
    options?: {
      readonly cadence?: Cadence | undefined;
      readonly status?: string;
    },
  ) => Promise<boolean>;
  // Runs a change, showing shown's change to the page and its status at
  // once: shown's status, or the change's own.
  readonly runOn: (
    list: ListOf,
    change: ListItemChange,
    shown?: ChangeShown,
  ) => Promise<boolean>;
  readonly historyAction: ListHistoryAction | undefined;
  readonly busy: boolean;
  readonly status: string | undefined;
  readonly problem: string | undefined;
  readonly link: ActionLink | undefined;
  readonly arrived?: boolean;
}

interface ListTarget {
  readonly questId: QuestId;
  readonly listId: ListId;
}

// Runs an item change and remembers which list receives its Undo or Redo.
function useListChangeAction(): Omit<ListChanges, "addTo" | "runOn"> & {
  readonly runOn: (
    target: ListTarget,
    change: ListItemChange,
    outcome?: Outcome,
  ) => Promise<boolean>;
} {
  const { run, undoVersion, redoVersion, busy, status, problem, link } =
    useQuestAction(changeListItemAction);
  const lastListRef = useRef<ListTarget | undefined>(undefined);
  const runOn = useCallback(
    (
      target: ListTarget,
      change: ListItemChange,
      outcome?: Outcome,
    ): Promise<boolean> =>
      run(
        { ...target, change },
        {
          ...outcome,
          keep: (saved: SavedQuestAction): void => {
            lastListRef.current = target;
            outcome?.keep?.(saved);
          },
        },
      ),
    [run],
  );
  let kind: ListHistoryAction["kind"] = "undo";
  let savedStatus: string = LISTS_COPY.undoneChange;
  if (redoVersion !== undefined) {
    kind = "redo";
    savedStatus = LISTS_COPY.redoneChange;
  }
  const version = redoVersion ?? undoVersion;
  const reverse = useCallback(async (): Promise<void> => {
    const list = lastListRef.current;
    if (list !== undefined && version !== undefined) {
      await runOn(
        list,
        { kind, version },
        {
          status: status ?? savedStatus,
          savedStatus,
        },
      );
    }
  }, [kind, runOn, savedStatus, status, version]);
  let historyAction: ListHistoryAction | undefined;
  if (version !== undefined) {
    historyAction = { kind, run: reverse };
  }
  return { runOn, historyAction, busy, status, problem, link };
}

interface ListPageChanges {
  readonly listId: ListId;
  readonly itemId?: ListItemId;
  readonly onSaved?: (
    change: ListItemChange,
    status: string,
    saved: SavedQuestAction,
  ) => void;
  readonly onMoveHistory?: (target: ListAddress) => void;
}

function useListChanges(questId: QuestId, page?: ListPageChanges): ListChanges {
  const { listId, itemId, onSaved, onMoveHistory } = page ?? {};
  let address: ListAddress | undefined;
  if (listId !== undefined) {
    address = { questId, listId, itemId };
  }
  const { receipt, offer } = useListHandoff(address);
  const { runOn: run, ...feedback } = useListChangeAction();
  const runOn = useCallback(
    (
      list: ListOf,
      change: ListItemChange,
      {
        show,
        status = LISTS_COPY.changed(change, list.type),
        formProblem,
      }: ChangeShown = {},
    ): Promise<boolean> => {
      if (receipt !== undefined) {
        offer(undefined);
      }
      function keep(saved: SavedQuestAction): void {
        onSaved?.(change, saved.message ?? status, saved);
      }
      let outcome: Outcome = { status, keep };
      if (formProblem !== undefined) {
        outcome = { savedStatus: status, formProblem, keep };
      }
      if (show !== undefined) {
        outcome = { ...outcome, show };
      }
      return run({ questId, listId: list.id }, change, outcome);
    },
    [onSaved, offer, questId, receipt, run],
  );
  async function reverseTransferred(): Promise<void> {
    if (receipt === undefined) {
      return;
    }
    const { source, target, redoDestination, status, version } = receipt;
    let kind: ListHistoryAction["kind"] = "undo";
    let savedStatus: string = LISTS_COPY.undoneChange;
    let moveTo: ListAddress | undefined;
    if (source.itemId !== undefined) {
      moveTo = source;
    }
    if (redoDestination !== undefined) {
      kind = "redo";
      savedStatus = LISTS_COPY.redoneChange;
      moveTo = redoDestination;
    }
    await run(
      source,
      { kind, version },
      {
        status,
        savedStatus,
        refused: (): void => {
          offer(undefined);
        },
        keep: (saved: SavedQuestAction): void => {
          offer(undefined);
          if (moveTo === undefined) {
            return;
          }
          if (saved.redoVersion !== undefined) {
            offer({
              source,
              target: moveTo,
              redoDestination: target,
              version: saved.redoVersion,
              status: savedStatus,
            });
          } else if (saved.undoVersion !== undefined) {
            offer({
              source,
              target: moveTo,
              version: saved.undoVersion,
              status: savedStatus,
            });
          }
          onMoveHistory?.(moveTo);
        },
      },
    );
  }
  const addTo = useCallback(
    (
      list: ListOf,
      contents: readonly ListItem[],
      text: string,
      {
        cadence,
        status,
      }: {
        readonly cadence?: Cadence | undefined;
        readonly status?: string;
      } = {},
    ): Promise<boolean> => {
      if (contents.some((item) => sameText(item, text))) {
        return Promise.resolve(false);
      }
      let change: ListItemChange = { kind: "add", text };
      if (list.type === "task" && cadence !== undefined) {
        change = { ...change, cadence };
      }
      if (status !== undefined) {
        return runOn(list, change, { status });
      }
      return runOn(list, change);
    },
    [runOn],
  );
  if (receipt !== undefined) {
    let kind: ListHistoryAction["kind"] = "undo";
    if (receipt.redoDestination !== undefined) {
      kind = "redo";
    }
    return {
      ...feedback,
      runOn,
      addTo,
      status: receipt.status,
      historyAction: { kind, run: reverseTransferred },
      arrived: true,
    };
  }
  return { ...feedback, runOn, addTo };
}

// A tally list's counter card for a list item, with its quest's today and
// the changes it runs.
interface TallyOf {
  readonly tally: Tally;
  readonly today: TallyQuest["today"];
  readonly changes: TallyChanges;
  readonly busy: boolean;
}

// A tally's change, shown on its card before the server saves it.
interface ShownChange {
  readonly id: ListItemId;
  readonly change: TallyChange;
}

function withChange(
  tallies: TallyQuest | undefined,
  { id, change }: ShownChange,
): TallyQuest | undefined {
  if (tallies === undefined) {
    return;
  }
  return withTallyChange(tallies, id, change);
}

// A tally list's counter cards: each list item's card, the tally changes'
// status and problem. A card waits while a list change or a tally change
// runs.
interface TallyCards {
  readonly cardOf: (item: ListItem) => TallyOf | undefined;
  readonly status: string | undefined;
  readonly problem: string | undefined;
}

function useTallyCards(
  questId: QuestId,
  tallies: TallyQuest | undefined,
  listBusy: boolean,
): TallyCards {
  const { start: startIncrement, ...increment } =
    useQuestAction(incrementTallyAction);
  const { start: startSet, ...set } = useQuestAction(setTallyDayAction);
  const [shown, showChange] = useOptimistic(tallies, withChange);
  const busy = increment.busy || set.busy || listBusy;
  function cardOf(item: ListItem): TallyOf | undefined {
    const tally = shown?.tallies.find((each) => each.id === item.id);
    if (shown === undefined || tally === undefined) {
      return;
    }
    const { today } = shown;
    const { id } = item;
    return {
      tally,
      today,
      busy,
      changes: {
        increment: (amount: string, refused: () => void): void => {
          startIncrement(
            { questId, id, amount },
            {
              status: TALLIES_COPY.saved,
              show: (): void => {
                showChange({ id, change: { kind: "increment", amount } });
              },
              refused,
            },
          );
        },
        setToday: (total: string, refused: () => void): void => {
          startSet(
            { questId, id, date: today, total },
            {
              status: TALLIES_COPY.saved,
              show: (): void => {
                showChange({
                  id,
                  change: { kind: "set", date: today, total },
                });
              },
              refused,
            },
          );
        },
      },
    };
  }
  return {
    cardOf,
    status: increment.status ?? set.status,
    problem: increment.problem ?? set.problem,
  };
}

function editorFor(type: ListType): EditorOptions {
  return {
    label: LISTS_COPY.editListItem(type),
    placeholder: LISTS_COPY.addListItem(type),
    save: LISTS_COPY.saveEdit,
    cancel: LISTS_COPY.cancelEdit,
    maxLength: listItemLimit(type),
    multiline: type === "quick-note",
    validate: (value: string): ReturnType<EditorOptions["validate"]> => {
      const text = listItemText(type).safeParse(value).data;
      if (text === undefined) {
        return { problem: LISTS_COPY.changeProblems["invalid-text"] };
      }
      return { text };
    },
  };
}

export type { ListChanges, TallyOf };
export { editorFor, useListChangeAction, useListChanges, useTallyCards };
