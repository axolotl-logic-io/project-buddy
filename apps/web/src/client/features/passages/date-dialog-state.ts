"use client";

import { useCallback, useRef, useState } from "react";
import type { DateDraft } from "@/client/features/passages/dated.ts";
import type { PassageChanges } from "@/client/features/passages/passage-changes.ts";
import type { Refuse, SpellDraft } from "@/client/shared/spell-draft.ts";
import type { MovePassage } from "@/shared/contracts/passages/move-choices.ts";
import type { Passage } from "@/shared/contracts/passages/passage.ts";
import type { Spell } from "@/shared/contracts/passages/spell.ts";
import { sameText } from "@/shared/domain/passages/passage.ts";
import type { SpellChange } from "@/shared/domain/passages/spell.ts";
import type { LocalDate } from "@/shared/domain/streaks/streaks.ts";
import { DATES_COPY } from "@/shared/presentation/copy/dates.ts";
import { PASSAGES_COPY } from "@/shared/presentation/copy/passages.ts";
import { dayWords } from "@/shared/presentation/dates/date-words.ts";

const COPY: typeof DATES_COPY.dialog = DATES_COPY.dialog;

// Capture the scroll and day when an operation opens. Only the draft
// changes while the dialog is open.
interface DateOperation {
  readonly list: Passage;
  readonly today: LocalDate;
  readonly draft: DateDraft;
  readonly title: string;
  readonly submit: string;
  readonly saving?: string;
  readonly fixedText?: true;
  readonly validate?: (text: string) => { readonly text: string };
  readonly change: (draft: DateDraft) => SpellChange;
  readonly status?: (text: string, day: string) => string;
}
// A Prophecies passage's dialogs for adding or editing a prophecy or moving
// a spell into the passage. A successful save closes the dialog.
// Adding or changing a prophecy names its day in the status and marks it as
// fresh. Closing gives focus back to the control that opened the dialog.
interface DateDialogs {
  // Opens Add prophecy with text.
  readonly add: (text: string, opener: HTMLElement | null) => void;
  // Opens Edit prophecy on one of the passage's prophecies.
  readonly change: (item: Spell, opener: HTMLElement | null) => void;
  // Opens the dialog that moves a spell into a Prophecies passage.
  readonly move: (
    item: Spell,
    destination: MovePassage,
    opener: HTMLElement | null,
    fallback: HTMLElement | null,
  ) => void;
  // The prophecy saved last, which the passage marks.
  readonly fresh: DateDraft | undefined;
  readonly dialog: DateDialogProps;
}

function unchangedText(text: string): { readonly text: string } {
  return { text };
}

function useDateDialogs({
  list,
  contents,
  today,
  changes,
  onSaved,
}: {
  readonly list: Passage;
  // The list's items, which a new date mustn't repeat.
  readonly contents: readonly Spell[];
  // The quest's today, or undefined when no date is shown.
  readonly today: LocalDate | undefined;
  readonly changes: Pick<PassageChanges, "runOn">;
  // Called when a date is added or changed.
  readonly onSaved?: (draft: DateDraft) => void;
}): DateDialogs {
  const [opened, setOpened] = useState<DateOperation | undefined>();
  const [open, setOpen] = useState<boolean>(false);
  const [fresh, setFresh] = useState<DateDraft | undefined>();
  const openerRef = useRef<HTMLElement | null>(null);
  const fallbackRef = useRef<HTMLElement | null>(null);
  const { runOn } = changes;
  const show = useCallback(
    (
      operation: DateOperation,
      opener: HTMLElement | null,
      fallback: HTMLElement | null = null,
    ): void => {
      openerRef.current = opener;
      fallbackRef.current = fallback;
      setOpened(operation);
      setOpen(true);
    },
    [],
  );
  const add = useCallback(
    (text: string, opener: HTMLElement | null): void => {
      if (today !== undefined) {
        show(
          {
            list,
            today,
            draft: { text, day: today },
            title: COPY.addTitle(list.name),
            submit: COPY.add,
            saving: COPY.adding,
            change: (draft: DateDraft): SpellChange => ({
              kind: "add",
              ...draft,
            }),
            status: DATES_COPY.added,
          },
          opener,
        );
      }
    },
    [list, show, today],
  );
  const change = useCallback(
    ({ id, text, day }: Spell, opener: HTMLElement | null): void => {
      if (today !== undefined && day !== null) {
        show(
          {
            list,
            today,
            draft: { text, day },
            title: COPY.changeTitle,
            submit: COPY.save,
            saving: COPY.saving,
            change: (draft: DateDraft): SpellChange => ({
              kind: "date",
              id,
              ...draft,
            }),
            status: DATES_COPY.changed,
          },
          opener,
        );
      }
    },
    [list, show, today],
  );
  const move = useCallback(
    (
      { id, text }: Spell,
      destination: MovePassage,
      opener: HTMLElement | null,
      fallback: HTMLElement | null,
    ): void => {
      if (today === undefined) {
        return;
      }
      const { today: destinationDay, id: destinationGrimoire } =
        destination.quest;
      show(
        {
          list,
          today: destinationDay,
          draft: { text, day: destinationDay },
          title: PASSAGES_COPY.chooseMoveDay(destination.list.name),
          submit: COPY.save,
          fixedText: true,
          validate: unchangedText,
          change: ({ day }: DateDraft): SpellChange => ({
            kind: "move",
            id,
            destination: destination.list.id,
            destinationGrimoire,
            day,
          }),
        },
        opener,
        fallback,
      );
    },
    [list, show, today],
  );
  const save = useCallback(
    async ({ text, day }: SpellDraft, refuse: Refuse): Promise<boolean> => {
      if (opened === undefined || day === undefined) {
        return false;
      }
      const draft = { text, day };
      const request = opened.change(draft);
      const dayInStatus = dayWords(day, opened.today).inStatus;
      if (request.kind !== "move") {
        const same = contents.find(
          (item) =>
            item.day === day &&
            sameText(item, text) &&
            (request.kind !== "date" || item.id !== request.id),
        );
        if (same !== undefined) {
          refuse(COPY.already(same.text, dayInStatus));
          return false;
        }
      }
      const saved = await runOn(opened.list, request, {
        status: opened.status?.(text, dayInStatus),
        formProblem: refuse,
      });
      if (!saved) {
        return false;
      }
      setOpen(false);
      if (request.kind !== "move") {
        setFresh(draft);
        onSaved?.(draft);
      }
      return true;
    },
    [contents, onSaved, opened, runOn],
  );
  const closed = useCallback((): boolean => {
    const opener = openerRef.current;
    if (opener?.isConnected === true) {
      opener.focus();
    } else if (fallbackRef.current !== null) {
      fallbackRef.current.focus();
    }
    return false;
  }, []);
  return {
    add,
    change,
    move,
    fresh,
    dialog: { opened, open, setOpen, save, closed },
  };
}

interface DateDialogProps {
  readonly opened: DateOperation | undefined;
  readonly open: boolean;
  readonly setOpen: (open: boolean) => void;
  readonly save: (draft: SpellDraft, refuse: Refuse) => Promise<boolean>;
  readonly closed: () => boolean;
}

export type { DateDialogProps, DateDialogs };
export { useDateDialogs };
