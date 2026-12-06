"use client";

import {
  type ChangeEvent,
  type JSX,
  type SubmitEvent,
  startTransition,
  useActionState,
  useCallback,
  useState,
} from "react";
import { Button } from "@/components/ui/button.tsx";
import { SelectField, TextField } from "@/components/ui/field.tsx";
import { FormStatus, Notice } from "@/components/ui/form-message.tsx";
import type { QuestId } from "@/ids.ts";
import { ITEM_LIST_TYPE } from "@/lists/list.ts";
import { saveListAction } from "@/lists/list-actions.ts";
import type { MoveQuest } from "@/lists/list-move-choices.ts";
import type { List } from "@/lists/list-store.ts";
import { LISTS_COPY } from "@/ui/copy/lists.ts";
import { QUEST_SHARING_COPY } from "@/ui/copy/quest-members.ts";

// A list's settings: its name and type.
function ListSettings({
  questId,
  list,
  quests,
  count,
}: {
  readonly questId: QuestId;
  readonly list: List;
  readonly quests: readonly MoveQuest[];
  readonly count: number;
}): JSX.Element {
  const [state, action, pending] = useActionState(saveListAction, {});
  const { name: nameDraft, type: typeDraft } = state.draft ?? {};
  const [destination, setDestination] = useState<string>(questId);
  const choose = useCallback((event: ChangeEvent<HTMLSelectElement>): void => {
    setDestination(event.currentTarget.value);
  }, []);
  // Once hydrated, the form isn't reset after a save, so a refused save
  // keeps the chosen quest and its notice in step.
  const submit = useCallback(
    (event: SubmitEvent<HTMLFormElement>): void => {
      event.preventDefault();
      const form = new FormData(event.currentTarget);
      startTransition(() => {
        action(form);
      });
    },
    [action],
  );
  const source = quests.find(({ id }) => id === questId);
  const target = quests.find(({ id }) => id === destination);
  return (
    <form
      action={action}
      onSubmit={submit}
      className="list-settings-form"
      aria-label={LISTS_COPY.settings}
    >
      <input name="questId" type="hidden" value={questId} />
      <input name="listId" type="hidden" value={list.id} />
      <TextField
        label={LISTS_COPY.fields.name}
        name="name"
        defaultValue={nameDraft ?? list.name}
        required={true}
      />
      <SelectField
        label={LISTS_COPY.fields.type}
        name="type"
        defaultValue={typeDraft ?? list.type}
      >
        {ITEM_LIST_TYPE.options.map((type) => (
          <option key={type} value={type}>
            {LISTS_COPY.types[type]}
          </option>
        ))}
      </SelectField>
      {source !== undefined && (
        <SelectField
          label={LISTS_COPY.fields.quest}
          name="destination"
          value={destination}
          onChange={choose}
        >
          {quests.map(({ id, name, active, sharing }) => (
            <option key={id} value={id} disabled={!active && id !== questId}>
              {QUEST_SHARING_COPY.option(name, sharing)}
            </option>
          ))}
        </SelectField>
      )}
      <Button type="submit" disabled={pending}>
        {LISTS_COPY.save}
      </Button>
      {source !== undefined &&
        target !== undefined &&
        target.id !== source.id && (
          <Notice>
            {LISTS_COPY.listLeaves(list, source.name, target.name, count)}
          </Notice>
        )}
      <FormStatus>
        {state.error}
        {state.saved === true && LISTS_COPY.saved}
      </FormStatus>
    </form>
  );
}

export { ListSettings };
