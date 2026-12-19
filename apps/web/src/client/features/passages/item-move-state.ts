"use client";

import {
  type ComponentProps,
  type SubmitEvent,
  useCallback,
  useMemo,
  useRef,
  useState,
} from "react";
import type { DateDialogs } from "@/client/features/passages/date-dialog-state.ts";
import type { PassageChanges } from "@/client/features/passages/passage-changes.ts";
import { reportAsyncEventFailure } from "@/client/shared/async-event.ts";
import { usePassageDestination } from "@/client/shared/passage-destination.ts";
import type { SelectField } from "@/client/shared/ui/field.tsx";
import type {
  MoveGrimoire,
  MovePassage,
} from "@/shared/contracts/passages/move-choices.ts";
import type { Passage } from "@/shared/contracts/passages/passage.ts";
import type { Spell } from "@/shared/contracts/passages/spell.ts";
import type { GrimoireId } from "@/shared/domain/ids.ts";

interface ItemMove {
  readonly show: (item: Spell, opener: HTMLElement | null) => void;
  readonly dialog: ItemMoveDialogProps;
}

function useItemMove({
  questId,
  list,
  quests,
  changes: { busy, runOn },
  toDate,
  fallback,
}: {
  readonly questId: GrimoireId;
  readonly list: Passage;
  readonly quests: readonly MoveGrimoire[];
  readonly changes: PassageChanges;
  readonly toDate: DateDialogs["move"];
  readonly fallback: { readonly current: HTMLElement | null };
}): ItemMove {
  const [item, setItem] = useState<Spell | undefined>(undefined);
  const [open, setOpen] = useState(false);
  const [problem, setProblem] = useState<string | undefined>(undefined);
  const {
    questId: destinationGrimoire,
    quest,
    scroll,
    chooseGrimoire,
    passageField,
  } = usePassageDestination<Passage, MoveGrimoire>(quests, questId, list.id);
  const destination = useMemo((): MovePassage | undefined => {
    if (quest?.active === true && scroll !== undefined) {
      return { quest, list: scroll };
    }
    return undefined;
  }, [quest, scroll]);
  const openerRef = useRef<HTMLElement | null>(null);
  const dayRef = useRef<MovePassage | undefined>(undefined);
  const show = useCallback(
    (subject: Spell, opener: HTMLElement | null): void => {
      openerRef.current = opener;
      setProblem(undefined);
      chooseGrimoire();
      setItem(subject);
      setOpen(true);
    },
    [chooseGrimoire],
  );
  const move = useCallback(
    async (subject: Spell, target: MovePassage): Promise<void> => {
      // A list item becoming a date needs its day first. A date moved
      // from another Dates list keeps its own day, so it moves at once.
      if (target.list.type === "date" && list.type !== "date") {
        dayRef.current = target;
        setOpen(false);
        return;
      }
      setProblem(undefined);
      if (
        await runOn(
          list,
          {
            kind: "move",
            id: subject.id,
            destination: target.list.id,
            destinationGrimoire: target.quest.id,
          },
          { formProblem: setProblem },
        )
      ) {
        setOpen(false);
      }
    },
    [list, runOn],
  );
  const submit = useCallback(
    (event: SubmitEvent<HTMLFormElement>): void => {
      event.preventDefault();
      if (!busy && item !== undefined && destination !== undefined) {
        reportAsyncEventFailure(move(item, destination));
      }
    },
    [busy, destination, item, move],
  );
  const closed = useCallback((): false => {
    const day = dayRef.current;
    dayRef.current = undefined;
    const opener = openerRef.current;
    if (day !== undefined && item !== undefined) {
      toDate(item, day, opener, fallback.current);
      return false;
    }
    if (opener?.isConnected === true) {
      opener.focus();
    } else {
      fallback.current?.focus();
    }
    return false;
  }, [fallback, item, toDate]);
  return {
    show,
    dialog: {
      type: list.type,
      item,
      open,
      setOpen,
      busy,
      closed,
      submit,
      problem,
      quests,
      questId,
      destination,
      destinationGrimoire,
      chooseGrimoire,
      passageField,
    },
  };
}

interface ItemMoveDialogProps {
  readonly type: Passage["type"];
  readonly item: Spell | undefined;
  readonly open: boolean;
  readonly setOpen: (open: boolean) => void;
  readonly busy: boolean;
  readonly closed: () => boolean;
  readonly submit: (event: SubmitEvent<HTMLFormElement>) => void;
  readonly problem: string | undefined;
  readonly quests: readonly MoveGrimoire[];
  readonly questId: GrimoireId;
  readonly destination: MovePassage | undefined;
  readonly destinationGrimoire: string;
  readonly chooseGrimoire: (value: string) => void;
  readonly passageField: Pick<
    ComponentProps<typeof SelectField>,
    "value" | "onValueChange" | "options"
  >;
}

export type { ItemMove, ItemMoveDialogProps };
export { useItemMove };
