"use client";

import { type ComponentProps, type JSX, useCallback, useState } from "react";
import {
  editorFor,
  type PassageChangeAction,
  usePassageChangeAction,
} from "@/client/features/passages/passage-changes.ts";
import type { Refuse, SpellDraft } from "@/client/shared/spell-draft.ts";
import { Button } from "@/client/shared/ui/button.tsx";
import { SelectControl } from "@/client/shared/ui/field.tsx";
import type {
  ComingDate,
  PropheciesPassages,
} from "@/shared/contracts/passages/dates.ts";
import type { StreakTaskPassages } from "@/shared/contracts/streaks/streak-task-passages.ts";
import { sameText } from "@/shared/domain/passages/passage.ts";
import type { Cadence } from "@/shared/domain/streaks/streaks.ts";
import { DATES_COPY } from "@/shared/presentation/copy/dates.ts";
import { HOME_COPY } from "@/shared/presentation/copy/home.ts";
import { dayWords } from "@/shared/presentation/dates/date-words.ts";

import { SpellComposer } from "./spell-composer.tsx";

const DATE_COPY: typeof DATES_COPY.dialog = DATES_COPY.dialog;

type ComposerField = ComponentProps<typeof SpellComposer>["field"];

type HomeSpellDestination =
  | {
      readonly passages: PropheciesPassages;
      readonly dates: readonly ComingDate[];
    }
  | {
      readonly passages: StreakTaskPassages;
      readonly cadence: Cadence;
    };

function HomeSpellAdd({
  destination,
  action: { run, busy },
}: {
  readonly destination: HomeSpellDestination;
  readonly action: PassageChangeAction;
}): JSX.Element | null {
  const [picked, setPicked] = useState<string | undefined>();
  const { choices } = destination.passages;
  let defaultPassage: string | undefined;
  let title: string = DATES_COPY.home.addDate;
  let field: ComposerField = {
    label: DATES_COPY.home.field,
    hint: DATES_COPY.home.hint,
  };
  let cadence: Cadence | undefined;
  if ("cadence" in destination) {
    ({ cadence } = destination);
    defaultPassage = destination.passages.defaults[cadence];
    title = HOME_COPY.addTask(cadence);
    field = { label: HOME_COPY.taskField };
  } else {
    ({ defaultPassage } = destination.passages);
  }
  const list =
    choices.find(({ id }) => id === (picked ?? defaultPassage)) ?? choices[0];
  const save = useCallback(
    (draft: SpellDraft, refuse: Refuse): Promise<boolean> => {
      if (list === undefined) {
        return Promise.resolve(false);
      }
      const { id, questId, grimoireName, name } = list;
      const { text, day } = draft;
      let savedStatus: string;
      if ("dates" in destination) {
        if (
          day === undefined ||
          !("today" in list) ||
          typeof list.today !== "string"
        ) {
          return Promise.resolve(false);
        }
        const words = dayWords(day, list.today).inStatus;
        const match = destination.dates.find(
          (item) =>
            item.listId === id && item.day === day && sameText(item, text),
        );
        if (match !== undefined) {
          refuse(DATE_COPY.already(match.text, words));
          return Promise.resolve(false);
        }
        savedStatus = DATES_COPY.home.added(
          text,
          HOME_COPY.passageName(grimoireName, name),
          words,
        );
      } else {
        savedStatus = HOME_COPY.taskAdded(text, grimoireName, name);
      }
      return run(
        { questId, listId: id, change: { kind: "add", ...draft } },
        { formProblem: refuse, savedStatus },
      );
    },
    [destination, list, run],
  );
  if (list === undefined) {
    return null;
  }
  let date: ComponentProps<typeof SpellComposer>["date"];
  let type: "task" | "date" = "task";
  if ("today" in list && typeof list.today === "string") {
    type = "date";
    date = {
      today: list.today,
      destination: list.id,
      title: DATE_COPY.addTitle(
        HOME_COPY.passageName(list.grimoireName, list.name),
      ),
    };
  }
  return (
    <SpellComposer
      field={field}
      validate={editorFor(type).validate}
      blocked={busy}
      dialog={{
        cancelLabel: HOME_COPY.cancel,
        submitLabel: HOME_COPY.add,
        modal: {
          title,
          closeLabel: HOME_COPY.close,
          onCloseAutoFocus: (): true => {
            setPicked(undefined);
            return true;
          },
          trigger: (
            <Button className="self-start" variant="link" icon="plus">
              {title}
            </Button>
          ),
        },
      }}
      after={
        <SelectControl
          aria-label={HOME_COPY.passageField}
          disabled={busy}
          onValueChange={setPicked}
          value={list.id}
          options={choices.map(({ id, grimoireName, name }) => ({
            value: id,
            label: HOME_COPY.passageName(grimoireName, name),
          }))}
        />
      }
      defaultCadence={cadence}
      offerCadence={type === "task"}
      date={date}
      save={save}
    />
  );
}

function ComingDateAdd({
  passages,
  dates,
}: {
  readonly passages: PropheciesPassages;
  readonly dates: readonly ComingDate[];
}): JSX.Element {
  const action = usePassageChangeAction();
  return <HomeSpellAdd action={action} destination={{ passages, dates }} />;
}

export { ComingDateAdd, HomeSpellAdd };
