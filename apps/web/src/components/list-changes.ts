"use client";

import { useCallback, useOptimistic } from "react";
import type { EditorOptions } from "@/components/ui/editable-list-contract.ts";
import {
  type ActionLink,
  type Outcome,
  type QuestActionResult,
  useQuestAction,
} from "@/components/use-quest-action.ts";
import type { QuestId } from "@/ids.ts";
import { type ListType, listItemLimit, listItemText } from "@/lists/list.ts";
import type {
  ListChangeRequest,
  ListItemChange,
  ListItemId,
} from "@/lists/list-item.ts";
import { changeListItemAction } from "@/lists/list-item-actions.ts";
import type { ListItem } from "@/lists/list-item-store.ts";
import type { List } from "@/lists/list-store.ts";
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
}

interface ListChangeAction extends Omit<ListChanges, "runOn"> {
  readonly run: (
    request: ListChangeRequest,
    outcome?: Outcome,
  ) => Promise<boolean>;
}

function useListChangeAction(): ListChangeAction {
  const {
    run,
    savedRequest,
    undoVersion,
    redoVersion,
    busy,
    status: lastStatus,
    problem,
    link,
  } = useQuestAction<ListChangeRequest>(changeListItemAction);
  const version = redoVersion ?? undoVersion;
  let kind: ListHistoryAction["kind"] = "undo";
  let savedStatus: string = LISTS_COPY.undoneChange;
  if (redoVersion !== undefined) {
    kind = "redo";
    savedStatus = LISTS_COPY.redoneChange;
  }
  async function reverse(): Promise<void> {
    if (savedRequest === undefined || version === undefined) {
      return;
    }
    const request = {
      questId: savedRequest.questId,
      listId: savedRequest.listId,
      change: { kind, version },
    };
    const outcome = {
      status: lastStatus ?? savedStatus,
      savedStatus,
    };
    await run(request, outcome);
  }
  let historyAction: ListHistoryAction | undefined;
  if (version !== undefined) {
    historyAction = { kind, run: reverse };
  }
  return {
    run,
    historyAction,
    status: lastStatus,
    busy,
    problem,
    link,
  };
}

function useListChanges(questId: QuestId): ListChanges {
  const { run, ...feedback } = useListChangeAction();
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
      let outcome: Outcome = { status };
      if (formProblem !== undefined) {
        outcome = { savedStatus: status, formProblem };
      }
      if (show !== undefined) {
        outcome = { ...outcome, show };
      }
      return run({ questId, listId: list.id, change }, outcome);
    },
    [questId, run],
  );
  return { ...feedback, runOn };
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
  const { start, busy, status, problem } = useQuestAction(
    ({ id, change }: ShownChange): Promise<QuestActionResult> => {
      if (change.kind === "increment") {
        return incrementTallyAction({ questId, id, amount: change.amount });
      }
      return setTallyDayAction({
        questId,
        id,
        date: change.date,
        total: change.total,
      });
    },
  );
  const [shown, showChange] = useOptimistic(tallies, withChange);
  function cardOf(item: ListItem): TallyOf | undefined {
    const tally = shown?.tallies.find((each) => each.id === item.id);
    if (shown === undefined || tally === undefined) {
      return;
    }
    const { today } = shown;
    function run(change: TallyChange, refused: () => void): void {
      const request = { id: item.id, change };
      start(request, {
        status: TALLIES_COPY.saved,
        show: (): void => {
          showChange(request);
        },
        refused,
      });
    }
    return {
      tally,
      today,
      busy: busy || listBusy,
      changes: {
        increment: (amount: string, refused: () => void): void => {
          run({ kind: "increment", amount }, refused);
        },
        setToday: (total: string, refused: () => void): void => {
          run({ kind: "set", date: today, total }, refused);
        },
      },
    };
  }
  return { cardOf, status, problem };
}

function editorFor(type: ListType): EditorOptions {
  return {
    label: LISTS_COPY.editListItem(type),
    save: LISTS_COPY.saveEdit,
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
