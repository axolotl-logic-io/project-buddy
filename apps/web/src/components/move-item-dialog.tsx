"use client";

import { Dialog } from "radix-ui";
import { type JSX, useCallback, useRef, useState } from "react";
import type { DateDialogs } from "@/components/date-dialogs.tsx";
import type { ListChanges } from "@/components/list-changes.ts";
import { FrameCorners } from "@/components/ui/frame-corners.tsx";
import type { QuestId } from "@/ids.ts";
import type { ListItem } from "@/lists/list-item-store.ts";
import type { MoveList, MoveQuest } from "@/lists/list-move-choices.ts";
import type { List } from "@/lists/list-store.ts";

import { MoveForm } from "./move-item-form.tsx";

interface ItemMove {
  readonly show: (item: ListItem, opener: HTMLElement | null) => void;
  readonly dialog: JSX.Element | undefined;
}

function useItemMove({
  questId,
  list,
  quests,
  changes: { busy, problem, runOn },
  toDate,
  fallback,
}: {
  readonly questId: QuestId;
  readonly list: List;
  readonly quests: readonly MoveQuest[];
  readonly changes: ListChanges;
  readonly toDate: DateDialogs["move"];
  readonly fallback: { readonly current: HTMLElement | null };
}): ItemMove {
  const [item, setItem] = useState<ListItem>();
  const [open, setOpen] = useState(false);
  const [attempted, setAttempted] = useState(false);
  const openerRef = useRef<HTMLElement | null>(null);
  const dayRef = useRef<MoveList | undefined>(undefined);
  const show = useCallback(
    (subject: ListItem, opener: HTMLElement | null): void => {
      openerRef.current = opener;
      setAttempted(false);
      setItem(subject);
      setOpen(true);
    },
    [],
  );
  const changeOpen = useCallback(
    (next: boolean): void => {
      if (!busy) {
        setOpen(next);
      }
    },
    [busy],
  );
  const move = useCallback(
    async (destination: MoveList): Promise<void> => {
      if (item === undefined) {
        return;
      }
      // A list item becoming a date needs its day first. A date moved
      // from another Dates list keeps its own day, so it moves at once.
      if (destination.list.type === "date" && list.type !== "date") {
        dayRef.current = destination;
        setOpen(false);
        return;
      }
      setAttempted(true);
      if (
        await runOn(list, {
          kind: "move",
          id: item.id,
          destination: destination.list.id,
          destinationQuest: destination.quest.id,
        })
      ) {
        setOpen(false);
      }
    },
    [item, list, runOn],
  );
  const closed = useCallback(
    (event: Event): void => {
      event.preventDefault();
      const day = dayRef.current;
      dayRef.current = undefined;
      const opener = openerRef.current;
      if (day !== undefined && item !== undefined) {
        toDate(item, day, opener, fallback.current);
        return;
      }
      if (opener?.isConnected === true) {
        opener.focus();
      } else {
        fallback.current?.focus();
      }
    },
    [fallback, item, toDate],
  );
  let dialog: JSX.Element | undefined;
  if (item !== undefined) {
    let failure: string | undefined;
    if (attempted === true) {
      failure = problem;
    }
    dialog = (
      <Dialog.Root open={open} onOpenChange={changeOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className="dialog-overlay" />
          <Dialog.Content
            className="dialog-panel split-dialog"
            onCloseAutoFocus={closed}
          >
            <FrameCorners />
            <MoveForm
              quests={quests}
              source={{ questId, list }}
              item={item}
              busy={busy}
              problem={failure}
              onMove={move}
            />
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    );
  }
  return { show, dialog };
}

export type { ItemMove };
export { useItemMove };
