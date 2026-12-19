"use client";

import { type JSX, type RefObject, useCallback } from "react";
import {
  editorFor,
  type PassageChanges,
} from "@/client/features/passages/passage-changes.ts";
import type { Refuse, SpellDraft } from "@/client/shared/spell-draft.ts";
import type { Passage } from "@/shared/contracts/passages/passage.ts";
import type { Spell } from "@/shared/contracts/passages/spell.ts";
import { sameText } from "@/shared/domain/passages/passage.ts";
import type { SpellChange } from "@/shared/domain/passages/spell.ts";
import type { Cadence } from "@/shared/domain/streaks/streaks.ts";
import { EDITABLE_LIST_COPY } from "@/shared/presentation/copy/editable-list.ts";
import { GRIMOIRE_OVERVIEW_COPY } from "@/shared/presentation/copy/grimoire-overview.ts";
import { PASSAGES_COPY } from "@/shared/presentation/copy/passages.ts";
import type { EditorOptions } from "@/shared/presentation/ui/editable-list-contract.ts";

import { SpellComposer } from "./spell-composer.tsx";

const ADD_COPY: typeof GRIMOIRE_OVERVIEW_COPY.adder =
  GRIMOIRE_OVERVIEW_COPY.adder;

type SpellDialogChoice =
  | { readonly kind: "add" }
  | {
      readonly kind: "edit";
      readonly item: Spell;
      readonly opener: HTMLElement;
    };

// A refusal stays in the scroll's dialog. A successful mutation
// publishes its feedback and Undo through the scroll's action.
function SpellDialog({
  choice,
  list,
  contents,
  run,
  fallback,
  onClose,
}: {
  readonly choice: SpellDialogChoice;
  readonly list: Passage;
  readonly contents: readonly Spell[];
  readonly run: PassageChanges["runOn"];
  readonly fallback: RefObject<HTMLElement | null>;
  readonly onClose: () => void;
}): JSX.Element {
  const { id, type, name } = list;
  const editor = editorFor(type);
  let title = GRIMOIRE_OVERVIEW_COPY.addTo(type, name);
  let initial = "";
  let submitLabel: string = ADD_COPY.add;
  let pending: string = ADD_COPY.adding;
  let initialCadence: Cadence | undefined;
  if (choice.kind === "edit") {
    ({ label: title, save: submitLabel } = editor);
    initial = choice.item.text;
    pending = EDITABLE_LIST_COPY.saving;
    if (type === "task" && choice.item.recurring) {
      initialCadence = choice.item.cadence;
    }
  }

  const validate = useCallback(
    (text: string): ReturnType<EditorOptions["validate"]> => {
      const checked = editor.validate(text);
      if ("text" in checked && !sameText({ text: initial }, checked.text)) {
        const same = contents.find((item) => sameText(item, checked.text));
        if (same !== undefined) {
          return { problem: ADD_COPY.already(same.text, same.checkedOff) };
        }
      }
      return checked;
    },
    [contents, editor, initial],
  );
  const save = useCallback(
    ({ text, cadence }: SpellDraft, refuse: Refuse): Promise<boolean> => {
      let change: SpellChange;
      if (choice.kind === "edit") {
        const cadenceChanged = type === "task" && cadence !== initialCadence;
        if (text === choice.item.text && !cadenceChanged) {
          return Promise.resolve(true);
        }
        change = {
          kind: "edit",
          id: choice.item.id,
          text,
          ...(cadenceChanged && { cadence: cadence ?? null }),
        };
      } else {
        change = {
          kind: "add",
          text,
          ...(cadence !== undefined && { cadence }),
        };
      }
      return run({ id, type }, change, { formProblem: refuse });
    },
    [choice, id, initialCadence, run, type],
  );
  const closed = useCallback((): false => {
    if (choice.kind === "edit" && choice.opener.isConnected) {
      choice.opener.focus();
    }
    if (choice.kind === "add" || document.activeElement !== choice.opener) {
      fallback.current?.focus();
    }
    onClose();
    return false;
  }, [fallback, choice, onClose]);
  return (
    <SpellComposer
      initial={initial}
      field={{ label: ADD_COPY.text(type), maxLength: editor.maxLength }}
      multiline={editor.multiline === true}
      validate={validate}
      save={save}
      defaultCadence={initialCadence}
      offerCadence={type === "task"}
      dialog={{
        cancelLabel: PASSAGES_COPY.cancel,
        submitLabel,
        pending,
        modal: {
          title,
          closeLabel: PASSAGES_COPY.close,
          trigger: null,
          initiallyOpen: true,
          onCloseAutoFocus: closed,
        },
      }}
    />
  );
}

export { SpellDialog };
